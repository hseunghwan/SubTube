// 운영 대시보드(cycle1223.com/logs)용 요청 기록. 계약: cycle1223 저장소 docs/ops/subtube-ops-contract.md.
// 요청 하나가 끝나면 한 줄(계약 표의 필드만)을 메모리에 모았다가 1초마다 <data dir>/ops/requests-<UTC 날짜>.jsonl 에 덧붙인다.
// 요청을 처리하는 길에서는 배열에 넣기만 하고, 파일 쓰기와 오래된 파일 지우기(6시간마다)는 비동기로 한다. 기록이 실패해도 요청은 그대로다.
// IP, User-Agent 원문, referer, 쿠키, 쿼리 문자열, 이메일, 토큰은 남기지 않는다. node 내장 모듈만 쓴다.
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { appendFileSync, createReadStream, createWriteStream, promises as fs } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { pipeline } from "node:stream/promises";
import type { Bot } from "./bots";

export type Platform = "web" | "android" | "bot";
export type OpsRow = {
  ts: number;
  method: string;
  path: string;
  status: number;
  durMs: number;
  country: string | null;
  platform: Platform | null;
  user: string | null;
  units: number;
  /** 봇이면 {name, org, verified}(lib/bots.ts), 사람이면 null. 필드가 없으면 봇 구분을 하기 전에 쌓인 줄이다. */
  bot?: Bot | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;
export const RETENTION_MS = 30 * DAY_MS;
export const MAX_RANGE_MS = 31 * DAY_MS;
export const MAX_ROWS = 20_000;
const FLUSH_MS = 1000;
/** 이만큼 모이면 1초를 기다리지 않고 쓴다. */
const FLUSH_AT = 1000;
/** 디스크가 밀려도 메모리가 늘지 않게, 쓰기를 기다리는 줄은 이만큼만 들고 있다(넘치면 오래된 줄부터 버린다). */
const MAX_PENDING = 20_000;
const PRUNE_EVERY_MS = 6 * 60 * 60 * 1000;

/** 지울 사용자 표시를 적어 두는 파일. 지우다 멈춰도 다음 정리 때 이어서 지운다. */
const FORGET_FILE = "forget.json";
/** 삭제와 겹친 요청이 뒤늦게 쓰는 줄까지 지우도록, 이만큼 지난 뒤 한 번 더 훑고 나서 목록에서 뺀다. */
const FORGET_SETTLE_MS = 5 * 60 * 1000;

// ── 필드 만들기 ─────────────────────────────────────────────

const METHODS = new Set(["GET", "HEAD", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"]);
export const normMethod = (m: string | undefined) => (m && METHODS.has(m) ? m : "OTHER");

/** 이름처럼 보이는 경로 조각(소문자·하이픈, 확장자 하나)만 그대로 두고 나머지(영상·채널 ID, 해시, 퍼센트 인코딩)는 :id 로. */
const NAME_SEGMENT = /^[a-z][a-z-]{0,39}(\.[a-z0-9]{1,12})?$/;
const MAX_SEGMENTS = 6;

/** 쿼리를 뗀 경로를 계약의 path 로. /_next/static/ 아래 빌드 산출물은 하나로 묶는다. */
export function normalizePath(pathname: string): string {
  const p = pathname.split("?")[0].replace(/\/{2,}/g, "/");
  if (p === "/" || p === "") return "/";
  if (p.startsWith("/_next/")) return "/_next/*";
  const segs = p.split("/").slice(1);
  const trailing = segs.at(-1) === "";
  if (trailing) segs.pop();
  const out = segs.slice(0, MAX_SEGMENTS).map((s) => (NAME_SEGMENT.test(s) ? s : ":id"));
  if (segs.length > MAX_SEGMENTS) out.push("*");
  return "/" + out.join("/") + (trailing ? "/" : "");
}

/** 안드로이드 앱은 WebView UA 끝에 "SubtubeAndroid/<버전>" 을 붙인다(android/.../MainActivity.kt). */
const BOT_UA = /bot\b|bot\/|crawl|spider|slurp|mediapartners|facebookexternalhit|embedly|preview|headless|lighthouse|curl\/|wget\/|python|go-http-client|okhttp|java\/|httpclient|axios|node-fetch|undici/i;
export function platformOf(ua: string | undefined): Platform | null {
  if (!ua) return null;
  if (/\bSubtubeAndroid\//.test(ua)) return "android";
  if (BOT_UA.test(ua)) return "bot";
  return "web";
}

/** cf-ipcountry 는 두 글자(XX, T1 포함). 그 밖의 값은 버린다. */
export function countryOf(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v;
  return s && /^[A-Z0-9]{2}$/.test(s) ? s : null;
}

/** 로그인한 사용자 표시: "u_" + sha256(사용자 고유 ID + OPS_TOKEN) 앞 8자. OPS_TOKEN 을 모르면 원래 ID 를 거꾸로 찾을 수 없다. */
export function userTag(sub: string, secret: string): string {
  return "u_" + createHash("sha256").update(sub + secret).digest("hex").slice(0, 8);
}

// ── 요청마다 쓴 YouTube 할당량 ───────────────────────────────

const unitsStore = new AsyncLocalStorage<{ units: number }>();
/** quota.ts 가 YouTube 호출을 셀 때 부른다. 기록 중인 요청 안이면 그 요청의 units 에 더한다. */
export function addRequestUnits(units: number) {
  const s = unitsStore.getStore();
  if (s) s.units += units;
}
export function withUnits<T>(counter: { units: number }, fn: () => T): T {
  return unitsStore.run(counter, fn);
}

// ── 파일 ────────────────────────────────────────────────────

const FILE_RE = /^requests-(\d{4}-\d{2}-\d{2})\.jsonl$/;
const dayOf = (ts: number) => new Date(ts).toISOString().slice(0, 10);
const fileOf = (day: string) => `requests-${day}.jsonl`;
const dayStart = (day: string) => Date.parse(`${day}T00:00:00Z`);

export class OpsLog {
  private pending: OpsRow[] = [];
  private timer: NodeJS.Timeout | null = null;
  private writing: Promise<void> = Promise.resolve();
  private busy = 0;
  private warned = false;
  /** 지운 사용자 표시와 지운 시각. 삭제 직전에 들어온 요청이 뒤늦게 끝나 기록될 때 표시를 뺀다. */
  private forgotten = new Map<string, number>();

  readonly dir: string;
  constructor(dir: string) {
    this.dir = dir;
  }

  private warnOnce(what: string, e: unknown) {
    if (this.warned) return;
    this.warned = true;
    console.error(`[ops] ${what} 실패(이후 실패는 알리지 않습니다):`, (e as Error)?.message ?? e);
  }

  /** 요청 처리 길에서 부른다: 배열에 넣고 끝. */
  record(row: OpsRow) {
    if (row.user && row.ts <= (this.forgotten.get(row.user) ?? -1)) row.user = null;
    if (this.pending.length >= MAX_PENDING) this.pending.shift();
    this.pending.push(row);
    if (this.pending.length >= FLUSH_AT && this.busy === 0) void this.flush();
    else this.timer ??= setTimeout(() => void this.flush(), FLUSH_MS).unref();
  }

  /** 모아 둔 줄을 날짜별 파일에 덧붙인다. 앞선 쓰기가 끝난 뒤에 이어서 쓴다. */
  flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const rows = this.pending;
    this.pending = [];
    this.busy++;
    this.writing = this.writing.then(async () => {
      try {
        if (rows.length) {
          await fs.mkdir(this.dir, { recursive: true, mode: 0o700 });
          for (const [day, lines] of groupByDay(rows)) await fs.appendFile(path.join(this.dir, fileOf(day)), lines, { mode: 0o600 });
        }
      } catch (e) {
        this.warnOnce("요청 기록 쓰기", e);
      }
      this.busy--;
    });
    return this.writing;
  }

  /** 프로세스가 끝날 때(exit) 남은 줄을 동기로 쓴다. */
  flushSync() {
    const rows = this.pending;
    this.pending = [];
    if (!rows.length) return;
    try {
      for (const [day, lines] of groupByDay(rows)) appendFileSync(path.join(this.dir, fileOf(day)), lines, { mode: 0o600 });
    } catch (e) {
      this.warnOnce("요청 기록 쓰기", e);
    }
  }

  /** 지금 한 번, 이후 6시간마다 오래된 파일을 지운다(요청이 없는 날에도). */
  startPruning() {
    const run = () => void this.flush().then(() => this.prune()).catch((e) => this.warnOnce("오래된 요청 기록 지우기", e));
    run();
    setInterval(run, PRUNE_EVERY_MS).unref();
  }

  /** 이 사용자 표시를 지울 목록에 올린다(지운 시각까지의 줄만 대상이라, 다시 가입한 뒤의 기록은 그대로다). */
  markForgotten(tag: string, now = Date.now()): Promise<void> {
    this.forgotten.set(tag, now);
    return this.exclusive(async () => {
      const list = await this.forgetList();
      list[tag] = now;
      await fs.mkdir(this.dir, { recursive: true, mode: 0o700 });
      await this.writeForgetList(list);
    });
  }

  /** 목록에 오른 사용자 표시를 모든 요청 기록에서 null 로 바꾼다. 줄 자체(시각·경로·상태)는 남는다. 실패하면 던지고 목록은 남는다. */
  async eraseForgotten(now = Date.now()): Promise<void> {
    await this.flush();
    return this.exclusive(async () => {
      const list = await this.forgetList();
      const tags = Object.keys(list);
      if (!tags.length) return;
      const last = Math.max(...Object.values(list));
      for (const f of await this.files()) if (dayStart(f.day) <= last) await eraseTags(path.join(this.dir, f.name), list);
      for (const t of tags) if (now - list[t] >= FORGET_SETTLE_MS) {
        delete list[t];
        this.forgotten.delete(t);
      }
      await this.writeForgetList(list);
    });
  }

  /** 기록 파일을 덧붙이는 일과 겹치지 않게 차례로 돌린다. */
  private exclusive(job: () => Promise<void>): Promise<void> {
    const run = this.writing.then(job);
    this.writing = run.catch(() => undefined);
    return run;
  }

  private async forgetList(): Promise<Record<string, number>> {
    try {
      return JSON.parse(await fs.readFile(path.join(this.dir, FORGET_FILE), "utf8"));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return {};
      throw e;
    }
  }

  private async writeForgetList(list: Record<string, number>) {
    const file = path.join(this.dir, FORGET_FILE);
    if (!Object.keys(list).length) return fs.rm(file, { force: true });
    await fs.writeFile(`${file}.tmp`, JSON.stringify(list), { mode: 0o600 });
    await fs.rename(`${file}.tmp`, file);
  }

  /** 하루 전체가 30일보다 오래된 파일을 지우고, 지울 사용자 표시가 남아 있으면 마저 지운다. */
  async prune(now = Date.now()) {
    await this.eraseForgotten(now).catch((e) => this.warnOnce("요청 기록의 사용자 표시 지우기", e));
    for (const f of await this.files()) {
      if (dayStart(f.day) + DAY_MS <= now - RETENTION_MS) await fs.rm(path.join(this.dir, f.name), { force: true });
    }
  }

  private async files(): Promise<{ name: string; day: string }[]> {
    let names: string[];
    try {
      names = await fs.readdir(this.dir);
    } catch {
      return [];
    }
    return names.flatMap((name) => {
      const m = FILE_RE.exec(name);
      return m ? [{ name, day: m[1] }] : [];
    });
  }

  /**
   * from <= ts < to 인 줄을 최신순으로 최대 MAX_ROWS 개. 하루 파일씩 최신 날짜부터 읽고(줄 단위 스트림), 다 모이면 멈춘다.
   * 줄은 응답이 끝난 순서로 쌓여 파일 안에서는 ts 가 조금 뒤섞일 수 있어 파일마다 정렬한다.
   */
  async query(from: number, to: number): Promise<{ rows: OpsRow[]; truncated: boolean }> {
    await this.flush();
    const files = (await this.files())
      .filter((f) => dayStart(f.day) < to && dayStart(f.day) + DAY_MS > from)
      .sort((a, b) => (a.day < b.day ? 1 : -1));
    const rows: OpsRow[] = [];
    let truncated = false;
    for (const f of files) {
      if (rows.length >= MAX_ROWS) {
        // 이미 가득 찼다: 더 오래된 파일에 한 줄이라도 있으면 잘린 것이다.
        if (await readRows(path.join(this.dir, f.name), from, to, 1).then((r) => r.length > 0)) {
          truncated = true;
          break;
        }
        continue;
      }
      const day = await readRows(path.join(this.dir, f.name), from, to);
      day.sort((a, b) => b.ts - a.ts);
      const room = MAX_ROWS - rows.length;
      for (let i = 0; i < Math.min(room, day.length); i++) rows.push(day[i]);
      if (day.length > room) {
        truncated = true;
        break;
      }
    }
    return { rows, truncated };
  }
}

/** list 의 사용자 표시가 지운 시각까지의 줄에 있으면 user 를 null 로 바꿔 새 파일로 갈아 끼운다. 없으면 파일을 건드리지 않는다. */
async function eraseTags(file: string, list: Record<string, number>) {
  const strip = (line: string): string => {
    if (!line.includes('"user":"u_')) return line;
    let r: OpsRow;
    try {
      r = JSON.parse(line);
    } catch {
      return ""; // 쓰다 끊긴 줄: 조회에도 나오지 않는다
    }
    return r.user && r.ts <= (list[r.user] ?? -1) ? JSON.stringify({ ...r, user: null }) : line;
  };
  const lines = () => createInterface({ input: createReadStream(file, { encoding: "utf8" }), crlfDelay: Infinity });
  let found = false;
  for await (const line of lines()) if (!found && strip(line) !== line) found = true;
  if (!found) return;
  const tmp = `${file}.tmp`;
  await pipeline(
    async function* () {
      for await (const line of lines()) {
        const s = strip(line);
        if (s) yield s + "\n";
      }
    },
    createWriteStream(tmp, { mode: 0o600 }),
  );
  await fs.rename(tmp, file);
}

function groupByDay(rows: OpsRow[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of rows) {
    const day = dayOf(r.ts);
    out.set(day, (out.get(day) ?? "") + JSON.stringify(r) + "\n");
  }
  return out;
}

async function readRows(file: string, from: number, to: number, limit = Infinity): Promise<OpsRow[]> {
  const out: OpsRow[] = [];
  const stream = createReadStream(file, { encoding: "utf8" });
  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      if (!line) continue;
      let r: OpsRow;
      try {
        r = JSON.parse(line);
      } catch {
        continue; // 쓰다 끊긴 줄
      }
      if (typeof r?.ts !== "number" || r.ts < from || r.ts >= to) continue;
      out.push(r);
      if (out.length >= limit) break;
    }
  } catch {
    // 읽는 사이 지워진 파일
  } finally {
    lines.close();
    stream.destroy();
  }
  return out;
}
