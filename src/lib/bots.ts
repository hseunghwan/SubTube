// 요청이 봇인지, 어느 회사 봇인지, 주장이 맞는지(검증) 가린다. cycle1223.com 과 같은 규칙이다.
//   - User-Agent 에서 알려진 봇 이름을 찾고 운영 회사(org)를 붙인다.
//   - 검증: Google·Bing·Apple·Yandex 등은 역방향 DNS → 정방향 DNS 일치, OpenAI·Perplexity·DuckDuckGo·Ahrefs 처럼 IP 대역을
//     공개한 회사는 그 JSON 과 대조(하루 한 번 받아 캐시), 그 밖은 verified=null(확인 불가). 검증에 실패하면 false(사칭).
//   - UA 에 봇 표시가 없어도 HTTP 라이브러리 UA 이거나 클라우드(데이터센터) 대역에서 온 요청은 name "automation"(미확인 자동화).
// 요청 처리 길을 막지 않도록 응답이 끝난 뒤 부르고, IP 별 결과는 메모리에만 캐시한다. IP 는 저장하지 않는다.
// node 내장 모듈만 쓴다.
import { Resolver } from "node:dns/promises";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import https from "node:https";
import { isIP } from "node:net";
import path from "node:path";

export type Bot = { name: string; org: string | null; verified: boolean | null };

/** 미확인 자동화(UA 는 봇이라 하지 않지만 기계가 보낸 것으로 보이는 요청)의 name. */
export const AUTOMATION = "automation";

type Verify = { rdns: string[] } | { ranges: string } | null;
type Rule = { re: RegExp; name: string; org: string; verify: Verify };

const GOOGLE = { rdns: ["googlebot.com", "google.com", "googleusercontent.com"] };
const range = (url: string) => ({ ranges: url });

// 위에서부터 처음 맞는 것. 더 구체적인 이름을 먼저 둔다.
const RULES: Rule[] = [
  // cycle1223.com 의 가동 확인 요청(UA "cycle1223-uptime/1")
  { re: /cycle1223-uptime\//i, name: "cycle1223-uptime", org: "cycle1223", verify: null },
  { re: /Google-Extended/i, name: "Google-Extended", org: "Google", verify: GOOGLE },
  { re: /GoogleOther/i, name: "GoogleOther", org: "Google", verify: GOOGLE },
  { re: /Google-InspectionTool/i, name: "Google-InspectionTool", org: "Google", verify: GOOGLE },
  { re: /AdsBot-Google|Mediapartners-Google|APIs-Google|FeedFetcher-Google|Google-Read-Aloud|Storebot-Google/i, name: "Google-Other-Fetcher", org: "Google", verify: GOOGLE },
  { re: /Googlebot/i, name: "Googlebot", org: "Google", verify: GOOGLE },
  { re: /bingbot|BingPreview|adidxbot|msnbot/i, name: "Bingbot", org: "Microsoft", verify: { rdns: ["search.msn.com"] } },
  { re: /OAI-SearchBot/i, name: "OAI-SearchBot", org: "OpenAI", verify: range("https://openai.com/searchbot.json") },
  { re: /ChatGPT-User/i, name: "ChatGPT-User", org: "OpenAI", verify: range("https://openai.com/chatgpt-user.json") },
  { re: /GPTBot/i, name: "GPTBot", org: "OpenAI", verify: range("https://openai.com/gptbot.json") },
  // Anthropic 은 크롤러 IP 대역을 공개하지 않는다(공개된 것은 API 의 나가는 주소뿐) → 확인 불가.
  { re: /Claude-SearchBot/i, name: "Claude-SearchBot", org: "Anthropic", verify: null },
  { re: /Claude-User/i, name: "Claude-User", org: "Anthropic", verify: null },
  { re: /ClaudeBot|anthropic-ai|Claude-Web/i, name: "ClaudeBot", org: "Anthropic", verify: null },
  { re: /Perplexity-User/i, name: "Perplexity-User", org: "Perplexity", verify: range("https://www.perplexity.ai/perplexity-user.json") },
  { re: /PerplexityBot/i, name: "PerplexityBot", org: "Perplexity", verify: range("https://www.perplexity.ai/perplexitybot.json") },
  { re: /Applebot/i, name: "Applebot", org: "Apple", verify: { rdns: ["applebot.apple.com"] } },
  { re: /Amazonbot/i, name: "Amazonbot", org: "Amazon", verify: { rdns: ["crawl.amazonbot.amazon"] } },
  { re: /Bytespider/i, name: "Bytespider", org: "ByteDance", verify: null },
  { re: /meta-externalagent|meta-externalfetcher/i, name: "meta-externalagent", org: "Meta", verify: null },
  { re: /facebookexternalhit|facebookcatalog|WhatsApp/i, name: "facebookexternalhit", org: "Meta", verify: null },
  { re: /YandexBot|YandexImages|YandexMobileBot|YandexAccessibilityBot|YandexRenderResourcesBot|Yandex\w*Bot/i, name: "YandexBot", org: "Yandex", verify: { rdns: ["yandex.ru", "yandex.net", "yandex.com"] } },
  { re: /DuckDuckBot|DuckAssistBot/i, name: "DuckDuckBot", org: "DuckDuckGo", verify: range("https://duckduckgo.com/duckduckbot.json") },
  { re: /CCBot/i, name: "CCBot", org: "Common Crawl", verify: { rdns: ["crawl.commoncrawl.org"] } },
  { re: /Baiduspider/i, name: "Baiduspider", org: "Baidu", verify: { rdns: ["baidu.com", "baidu.jp"] } },
  { re: /Yeti\//i, name: "Yeti", org: "Naver", verify: { rdns: ["naver.com"] } },
  { re: /Daum(oa)?[ /]/i, name: "Daumoa", org: "Kakao", verify: null },
  { re: /kakaotalk-scrap/i, name: "kakaotalk-scrap", org: "Kakao", verify: null },
  { re: /PetalBot/i, name: "PetalBot", org: "Huawei", verify: { rdns: ["petalsearch.com"] } },
  { re: /SeznamBot/i, name: "SeznamBot", org: "Seznam", verify: null },
  { re: /AhrefsBot|AhrefsSiteAudit/i, name: "AhrefsBot", org: "Ahrefs", verify: range("https://api.ahrefs.com/v3/public/crawler-ip-ranges") },
  { re: /SemrushBot|SiteAuditBot|SplitSignalBot/i, name: "SemrushBot", org: "Semrush", verify: null },
  { re: /MJ12bot/i, name: "MJ12bot", org: "Majestic", verify: null },
  { re: /DotBot|rogerbot/i, name: "DotBot", org: "Moz", verify: null },
  { re: /DataForSeoBot/i, name: "DataForSeoBot", org: "DataForSEO", verify: null },
  { re: /Twitterbot/i, name: "Twitterbot", org: "X", verify: null },
  { re: /LinkedInBot/i, name: "LinkedInBot", org: "LinkedIn", verify: null },
  { re: /Slackbot|Slack-ImgProxy/i, name: "Slackbot", org: "Slack", verify: null },
  { re: /Discordbot/i, name: "Discordbot", org: "Discord", verify: null },
  { re: /TelegramBot/i, name: "TelegramBot", org: "Telegram", verify: null },
  { re: /UptimeRobot/i, name: "UptimeRobot", org: "UptimeRobot", verify: null },
  { re: /Pingdom/i, name: "Pingdom", org: "SolarWinds", verify: null },
  { re: /StatusCake/i, name: "StatusCake", org: "StatusCake", verify: null },
  { re: /Better ?Uptime|BetterStack/i, name: "BetterStack", org: "Better Stack", verify: null },
  { re: /Site24x7/i, name: "Site24x7", org: "Zoho", verify: null },
  { re: /Datadog/i, name: "Datadog", org: "Datadog", verify: null },
  { re: /Checkly/i, name: "Checkly", org: "Checkly", verify: null },
];

/** 이름 목록에 없지만 봇이라고 밝힌 UA. 그 낱말을 이름으로 쓴다. */
const GENERIC_BOT = /([A-Za-z][\w.-]{0,30}(?:bot|crawler|spider))\b/i;
const GENERIC_HINT = /bot\b|bot\/|crawl|spider|slurp/i;
/** 봇이라 하지 않는 HTTP 라이브러리·헤드리스 브라우저·스캐너(zgrab, masscan, nuclei) → 미확인 자동화. */
const AUTOMATION_UA = /^(curl|wget|python|go-http-client|okhttp|java\/|apache-httpclient|axios|node-fetch|undici|node|aiohttp|httpx|libwww-perl|ruby|php|scrapy|postmanruntime|insomnia)|HeadlessChrome|PhantomJS|Puppeteer|Playwright|Lighthouse|zgrab|masscan|nuclei/i;

/** UA 만 보고 정한 것. 검증 방법이 있으면 verify 가 붙는다. */
export type Claim = { name: string; org: string | null; verify: Verify };

export function claimOf(ua: string | undefined): Claim | null {
  if (!ua) return null;
  for (const r of RULES) if (r.re.test(ua)) return { name: r.name, org: r.org, verify: r.verify };
  if (GENERIC_HINT.test(ua)) {
    const m = GENERIC_BOT.exec(ua);
    return { name: m ? m[1] : "other-bot", org: null, verify: null };
  }
  return null;
}

export const isAutomationUa = (ua: string | undefined) => !ua || AUTOMATION_UA.test(ua);

// ── IP 대역 ────────────────────────────────────────────────

/** "::ffff:1.2.3.4" → "1.2.3.4". IP 가 아니면 null. */
export function normIp(ip: string | undefined | null): string | null {
  if (!ip) return null;
  const s = ip.trim().replace(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i, "$1");
  return isIP(s) ? s : null;
}

// tsconfig 의 target 이 ES2020 보다 낮아 BigInt 리터럴(1n) 대신 상수를 쓴다.
const B0 = BigInt(0), B1 = BigInt(1), B16 = BigInt(16), B128 = BigInt(128);

function v4num(ip: string): number {
  return ip.split(".").reduce((n, p) => n * 256 + Number(p), 0);
}

function v6num(ip: string): bigint {
  let s = ip;
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (v4) {
    const n = v4num(v4[1]);
    s = s.slice(0, -v4[1].length) + ((n >>> 16) & 0xffff).toString(16) + ":" + (n & 0xffff).toString(16);
  }
  const [head, tail] = s.split("::");
  const h = head ? head.split(":") : [];
  const t = tail !== undefined ? (tail ? tail.split(":") : []) : [];
  const parts = tail !== undefined ? [...h, ...Array(8 - h.length - t.length).fill("0"), ...t] : h;
  return parts.reduce((n, p) => (n << B16) | BigInt(parseInt(p || "0", 16)), B0);
}

/** 정렬·병합한 대역 목록. v4 는 Float64Array(시작, 끝 번갈아), v6 은 bigint 배열. */
export class IpRanges {
  readonly v4: Float64Array;
  readonly v6: bigint[];
  constructor(v4: Float64Array, v6: bigint[]) {
    this.v4 = v4;
    this.v6 = v6;
  }

  /** 디스크에 적는 모양: 병합한 범위만(AWS 는 CIDR 1.8만 개 → 범위 3천 개). */
  toSaved(): { v4: number[]; v6: string[] } {
    return { v4: Array.from(this.v4), v6: this.v6.map((x) => x.toString(16)) };
  }

  static fromSaved(s: { v4: number[]; v6: string[] }): IpRanges {
    return new IpRanges(Float64Array.from(s.v4), s.v6.map((x) => BigInt("0x" + x)));
  }

  static fromCidrs(cidrs: Iterable<string>): IpRanges {
    const a4: [number, number][] = [];
    const a6: [bigint, bigint][] = [];
    for (const c of cidrs) {
      const [ip, bitsRaw] = c.trim().split("/");
      const kind = isIP(ip);
      const bits = Number(bitsRaw ?? (kind === 4 ? 32 : 128));
      if (kind === 4 && bits >= 0 && bits <= 32) {
        const size = 2 ** (32 - bits);
        const start = Math.floor(v4num(ip) / size) * size;
        a4.push([start, start + size - 1]);
      } else if (kind === 6 && bits >= 0 && bits <= 128) {
        const host = B128 - BigInt(bits);
        const start = (v6num(ip) >> host) << host;
        a6.push([start, start + (B1 << host) - B1]);
      }
    }
    return new IpRanges(Float64Array.from(merge(a4, (x) => x + 1).flat()), merge(a6, (x) => x + B1).flat());
  }

  get size() {
    return this.v4.length / 2 + this.v6.length / 2;
  }

  has(ip: string): boolean {
    const kind = isIP(ip);
    if (kind === 4) return search(this.v4, v4num(ip));
    if (kind === 6) return search(this.v6, v6num(ip));
    return false;
  }
}

function merge<T extends number | bigint>(list: [T, T][], next: (x: T) => T): [T, T][] {
  list.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const out: [T, T][] = [];
  for (const [s, e] of list) {
    const last = out.at(-1);
    if (last && s <= next(last[1])) {
      if (e > last[1]) last[1] = e;
    } else out.push([s, e]);
  }
  return out;
}

function search<T extends number | bigint>(flat: ArrayLike<T>, x: T): boolean {
  let lo = 0, hi = flat.length / 2 - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (x < flat[mid * 2]) hi = mid - 1;
    else if (x > flat[mid * 2 + 1]) lo = mid + 1;
    else return true;
  }
  return false;
}

const CIDR_KEY = /"(?:ipv4Prefix|ipv6Prefix|ip_prefix|ipv6_prefix|cidr)"\s*:\s*"([^"]{3,50})"/g;
const MAX_LIST_CHARS = 20 * 1024 * 1024;

/**
 * 공개 목록에서 CIDR 만 뽑는다. JSON 은 {prefixes:[{ipv4Prefix|ipv6Prefix|ip_prefix|ipv6_prefix}]}, Oracle 은 {regions:[{cidrs:[{cidr}]}]},
 * DigitalOcean 은 "CIDR,국가,..." CSV. AWS 목록(2.7 MB)을 문자열 하나나 객체로 만들지 않도록 받는 대로 줄 단위로 읽는다.
 */
export async function cidrsFromChunks(chunks: AsyncIterable<string> | Iterable<string>, csv = false): Promise<string[]> {
  const out: string[] = [];
  const take = (line: string) => {
    if (csv) {
      const c = line.split(",")[0].trim();
      if (c.includes("/")) out.push(c);
    } else for (const m of line.matchAll(CIDR_KEY)) out.push(m[1]);
  };
  let rest = "";
  let total = 0;
  for await (const chunk of chunks) {
    total += chunk.length;
    if (total > MAX_LIST_CHARS) throw new Error("list too large");
    const lines = (rest + chunk).split("\n");
    rest = lines.pop()!;
    lines.forEach(take);
  }
  take(rest);
  return out;
}

/** 본문을 조각으로 내놓는다. 200 이 아니면 실패. 전역 fetch(undici)는 처음 쓸 때 RSS 를 40 MB 넘게 늘려서 쓰지 않는다. */
export type Fetcher = (url: string) => Promise<AsyncIterable<string> | Iterable<string>>;

export const httpsFetcher: Fetcher = (url) => httpsGet(url, 3);

function httpsGet(url: string, redirects: number): Promise<AsyncIterable<string>> {
  return new Promise((ok, fail) => {
    const req = https.get(url, { headers: { "user-agent": "subtube-ops/1 (bot verification)" }, timeout: 15_000 }, (res) => {
      const code = res.statusCode ?? 0;
      if (code >= 300 && code < 400 && res.headers.location && redirects > 0) {
        res.resume();
        return ok(httpsGet(new URL(res.headers.location, url).href, redirects - 1));
      }
      if (code !== 200) {
        res.resume();
        return fail(new Error(`HTTP ${code}`));
      }
      res.setEncoding("utf8");
      ok(res);
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", fail);
  });
}

/** 데이터센터(클라우드) 대역. 이 대역에서 브라우저 UA 로 온 요청도 미확인 자동화로 본다. */
export const DATACENTERS: { org: string; url: string; csv?: boolean }[] = [
  { org: "AWS", url: "https://ip-ranges.amazonaws.com/ip-ranges.json" },
  { org: "Google Cloud", url: "https://www.gstatic.com/ipranges/cloud.json" },
  { org: "Oracle Cloud", url: "https://docs.oracle.com/en-us/iaas/tools/public_ip_ranges.json" },
  { org: "DigitalOcean", url: "https://www.digitalocean.com/geo/google.csv", csv: true },
];

const DAY_MS = 24 * 60 * 60 * 1000;
const RETRY_MS = 60 * 60 * 1000;


/**
 * URL 별 대역 목록. 하루 한 번 받고, 받은 것은 <dir>/<이름>.json 에 대역만 적어 두어 재시작해도 다시 받지 않는다.
 * 받지 못했으면 1시간 뒤 다시 시도하고, 그동안 가진 것(없으면 null)을 쓴다.
 */
export class RangeCache {
  private lists = new Map<string, { ranges: IpRanges | null; at: number; loading?: Promise<void> }>();
  private readonly dir: string | null;
  private readonly fetcher: Fetcher;
  private readonly now: () => number;
  constructor(dir: string | null, fetcher: Fetcher = httpsFetcher, now: () => number = Date.now) {
    this.dir = dir;
    this.fetcher = fetcher;
    this.now = now;
  }

  private file(url: string) {
    return this.dir ? path.join(this.dir, url.replace(/^https?:\/\//, "").replace(/[^\w.-]+/g, "_") + ".json") : null;
  }

  /** 지금 가진 목록. 오래됐으면 뒤에서 새로 받는다(기다리지 않는다). 하나도 없으면 받을 때까지 기다린다. */
  async get(url: string, csv = false): Promise<IpRanges | null> {
    const e = this.entry(url, csv);
    if (!e.ranges && e.loading) await e.loading;
    return e.ranges;
  }

  /** 기다리지 않고 지금 가진 목록(없으면 null). 오래됐으면 뒤에서 새로 받는다. */
  peek(url: string, csv = false): IpRanges | null {
    return this.entry(url, csv).ranges;
  }

  private entry(url: string, csv: boolean) {
    let e = this.lists.get(url);
    if (!e) {
      e = { ranges: null, at: 0 };
      this.lists.set(url, e);
      const f = this.file(url);
      try {
        if (f) {
          const saved = JSON.parse(readFileSync(f, "utf8")) as { at: number; v4: number[]; v6: string[] };
          e.ranges = IpRanges.fromSaved(saved);
          e.at = saved.at;
        }
      } catch {
        // 아직 없음
      }
    }
    const age = this.now() - e.at;
    if (age >= (e.ranges ? DAY_MS : RETRY_MS)) e.loading ??= this.load(url, csv, e).finally(() => (e!.loading = undefined));
    return e;
  }

  private async load(url: string, csv: boolean, e: { ranges: IpRanges | null; at: number }) {
    try {
      const ranges = IpRanges.fromCidrs(await cidrsFromChunks(await this.fetcher(url), csv));
      if (!ranges.size) throw new Error("no prefixes");
      e.ranges = ranges;
      e.at = this.now();
      const f = this.file(url);
      if (f) {
        mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
        writeFileSync(`${f}.tmp`, JSON.stringify({ at: e.at, ...ranges.toSaved() }), { mode: 0o600 });
        renameSync(`${f}.tmp`, f);
      }
    } catch (err) {
      // 가진 목록은 그대로 두고 1시간 뒤 다시 받는다
      e.at = this.now() - (e.ranges ? DAY_MS - RETRY_MS : 0);
      console.warn(`[bots] IP 대역을 받지 못했습니다(${url}): ${(err as Error).message}`);
    }
  }
}

// ── 역방향·정방향 DNS ────────────────────────────────────────

export type Dns = { reverse(ip: string): Promise<string[]>; resolve4(h: string): Promise<string[]>; resolve6(h: string): Promise<string[]> };

/** true: 이름과 주소가 서로 맞음, false: PTR 이 없거나 도메인·주소가 안 맞음, null: DNS 가 답하지 않음. */
export async function verifyRdns(ip: string, domains: string[], dns: Dns): Promise<boolean | null> {
  let names: string[];
  try {
    names = await dns.reverse(ip);
  } catch (e) {
    const code = (e as { code?: string }).code;
    return code === "ENOTFOUND" || code === "ENODATA" ? false : null;
  }
  const host = names.map((n) => n.toLowerCase().replace(/\.$/, "")).find((n) => domains.some((d) => n === d || n.endsWith("." + d)));
  if (!host) return false;
  try {
    const addrs = isIP(ip) === 4 ? await dns.resolve4(host) : await dns.resolve6(host);
    return addrs.some((a) => normIp(a) === ip || (isIP(ip) === 6 && isIP(a) === 6 && v6num(a) === v6num(ip)));
  } catch (e) {
    const code = (e as { code?: string }).code;
    return code === "ENOTFOUND" || code === "ENODATA" ? false : null;
  }
}

// ── 분류기 ──────────────────────────────────────────────────

const CACHE_MAX = 5000;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
/** 동시에 진행하는 검증(DNS) 상한. 여러 IP 에서 봇을 사칭해 몰려와도 기다리는 줄과 DNS 질의가 쌓이지 않게, 넘치면 확인 불가로 둔다. */
const MAX_VERIFYING = 64;

export class BotClassifier {
  private cache = new Map<string, { bot: Bot | null; at: number }>();
  private pending = new Map<string, Promise<Bot | null>>();
  readonly ranges: RangeCache;
  private readonly dns: Dns;
  private readonly now: () => number;
  constructor(ranges: RangeCache, dns: Dns = new Resolver({ timeout: 2000, tries: 2 }), now: () => number = Date.now) {
    this.ranges = ranges;
    this.dns = dns;
    this.now = now;
  }

  /** 응답이 끝난 뒤 부른다. 같은 IP·UA 종류는 캐시에서 바로 답한다. */
  classify(ua: string | undefined, rawIp: string | undefined | null): Promise<Bot | null> {
    const claim = claimOf(ua);
    const ip = normIp(rawIp);
    const kind = claim ? `b:${claim.name}` : isAutomationUa(ua) ? "lib" : "web";
    // IP 를 모르면 검증할 수 없다
    if (!ip) return Promise.resolve(claim ? { name: claim.name, org: claim.org, verified: null } : kind === "lib" ? { name: AUTOMATION, org: null, verified: null } : null);
    if (!claim) {
      // 사람/라이브러리: 데이터센터 대역만 보면 되므로 캐시 없이 바로 정한다(대역 목록을 처음 받는 동안만 기다린다).
      if (!this.warm) return this.warmUp().then(() => this.human(kind, ip));
      return Promise.resolve(this.human(kind, ip));
    }
    const key = `${kind}|${ip}`;
    const hit = this.cache.get(key);
    if (hit && this.now() - hit.at < CACHE_TTL_MS) {
      // 최근에 쓴 것을 뒤로(오래 안 쓴 것부터 버린다)
      this.cache.delete(key);
      this.cache.set(key, hit);
      return Promise.resolve(hit.bot);
    }
    const running = this.pending.get(key);
    if (running) return running;
    if (this.pending.size >= MAX_VERIFYING) return Promise.resolve({ name: claim.name, org: claim.org, verified: null });
    const p = this.decide(claim, kind, ip)
      .catch(() => (claim ? { name: claim.name, org: claim.org, verified: null } : null))
      .then((bot) => {
        this.pending.delete(key);
        this.cache.delete(key);
        this.cache.set(key, { bot, at: this.now() });
        if (this.cache.size > CACHE_MAX) this.cache.delete(this.cache.keys().next().value!);
        return bot;
      });
    this.pending.set(key, p);
    return p;
  }

  private async decide(claim: Claim | null, kind: string, ip: string): Promise<Bot | null> {
    if (claim) {
      let verified: boolean | null = null;
      if (claim.verify && "rdns" in claim.verify) verified = await verifyRdns(ip, claim.verify.rdns, this.dns);
      else if (claim.verify && "ranges" in claim.verify) {
        const r = await this.ranges.get(claim.verify.ranges);
        verified = r ? r.has(ip) : null;
      }
      return { name: claim.name, org: claim.org, verified };
    }
    return this.human(kind, ip);
  }

  private warm = false;
  private warming: Promise<void> | null = null;
  /** 데이터센터 목록을 하나씩(동시에 큰 목록 여러 개를 풀지 않게) 처음 한 번 받는다. */
  warmUp(): Promise<void> {
    this.warming ??= (async () => {
      for (const d of DATACENTERS) await this.ranges.get(d.url, d.csv);
      this.warm = true;
    })();
    return this.warming;
  }

  private human(kind: string, ip: string): Bot | null {
    let dc: string | null = null;
    for (const d of DATACENTERS) {
      if (this.ranges.peek(d.url, d.csv)?.has(ip)) {
        dc = d.org;
        break;
      }
    }
    return kind === "lib" || dc ? { name: AUTOMATION, org: dc, verified: null } : null;
  }

  get cacheSize() {
    return this.cache.size;
  }
}
