// 모든 사용자가 함께 쓰는 공개 YouTube 데이터(영상 정보, 업로드 목록, 고정 댓글)를 <data dir>/cache/<name>.json 에 저장해서
// 서버를 다시 시작해도 같은 조회에 할당량을 다시 쓰지 않게 한다. 토큰 같은 사용자 비밀은 여기에 넣지 않는다.
// YouTube API 정책상 API 로 받은 데이터는 30일 넘게 두지 않으므로, 읽을 때와 쓸 때 30일 지난 항목을 버린다.
// node 내장 모듈만 써서 `node --test` 로 바로 시험할 수 있다.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

export const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const SAVE_EVERY_MS = 5 * 60 * 1000;

/** 저장 단위: 항목마다 받은 시각(at, epoch ms)이 있어야 30일 규칙을 적용할 수 있다. */
export type Entry<T> = { at: number; v: T };

export function readEntries<T>(dir: string, name: string, now = Date.now()): Map<string, Entry<T>> {
  const out = new Map<string, Entry<T>>();
  let raw: Record<string, Entry<T>>;
  try {
    raw = JSON.parse(readFileSync(path.join(dir, `${name}.json`), "utf8"));
  } catch {
    return out;
  }
  for (const [k, e] of Object.entries(raw)) {
    if (e && typeof e.at === "number" && now - e.at < MAX_AGE_MS) out.set(k, e);
  }
  return out;
}

/** 오래된 항목은 버리고, 남은 것이 limit 를 넘으면 받은 지 오래된 것부터 버린다. */
export function writeEntries<T>(dir: string, name: string, entries: Iterable<[string, Entry<T>]>, limit: number, now = Date.now()) {
  const fresh = [...entries].filter(([, e]) => now - e.at < MAX_AGE_MS).sort((a, b) => b[1].at - a[1].at).slice(0, limit);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, `${name}.json`);
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(Object.fromEntries(fresh)), { mode: 0o600 });
  renameSync(tmp, file);
}

type Saver = { dir: string; name: string; limit: number; snapshot: () => Iterable<[string, Entry<unknown>]>; dirty: boolean };
const savers: Saver[] = [];
let hooked = false;

function saveAll() {
  for (const s of savers) {
    if (!s.dirty) continue;
    s.dirty = false;
    try {
      writeEntries(s.dir, s.name, s.snapshot(), s.limit);
    } catch (e) {
      console.error(`[diskCache] ${s.name} 저장 실패:`, (e as Error).message);
    }
  }
}

/**
 * 캐시를 주기적으로(5분) 그리고 프로세스가 끝날 때 저장한다. 돌려준 함수를 캐시가 바뀔 때마다 부른다.
 * 저장은 동기 쓰기라 종료 신호 처리 중에도 끝까지 쓴다.
 */
export function persistEntries<T>(dir: string, name: string, limit: number, snapshot: () => Iterable<[string, Entry<T>]>): () => void {
  const s: Saver = { dir, name, limit, snapshot: snapshot as Saver["snapshot"], dirty: false };
  savers.push(s);
  if (!hooked) {
    hooked = true;
    setInterval(saveAll, SAVE_EVERY_MS).unref();
    process.once("beforeExit", saveAll);
    for (const sig of ["SIGTERM", "SIGINT"] as const) {
      process.once(sig, () => {
        saveAll();
        // 다른 핸들러(Next 등)가 없으면 기본 동작처럼 끝낸다.
        if (process.listenerCount(sig) === 0) process.exit(0);
      });
    }
  }
  return () => {
    s.dirty = true;
  };
}
