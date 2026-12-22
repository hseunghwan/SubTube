// SubTube 서버. Next 런타임 없이 node:http 하나로 /api/* 와 정적 UI(out/)를 내보낸다.
//   node dist/server.mjs            PORT(기본 3417), HOST(기본 127.0.0.1), SUBTUBE_OUT_DIR(기본 ./out)
// 환경 변수는 실행하는 쪽(systemd EnvironmentFile, scripts/dev.mjs)이 넣는다. .env 파일은 읽지 않는다.
import * as Sentry from "@sentry/node";
import { createReadStream, readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import { config, isMockMode } from "@/lib/config";
import { deleteAccount, setOpsForgetter, sweepMemory } from "@/lib/accountDeletion";
import { AccountSweeper, SWEEP_EVERY_MS } from "@/lib/accountSweep";
import { checkAuthorization, quotaMeter } from "@/lib/google";
import { BotClassifier, RangeCache } from "@/lib/bots";
import { countryOf, normalizePath, normMethod, OpsLog, type OpsRow, platformOf, userTag, withUnits } from "@/lib/opsLog";
import { SENTRY_ENABLED, sentryOptions } from "@/lib/sentry";
import { decodeSession, SESSION_COOKIE } from "@/lib/session";
import { encryptExistingTokens, listAccounts, readAccount, storeExists } from "@/lib/store";
import { handleOps, OPS_PREFIX } from "./ops";
import { routes } from "./routes";
import { readIndex, resolveStatic, sessionVariants } from "./static";
import { cookieValue, readCookie } from "./web";

const PORT = Number(process.env.PORT ?? 3417);
const HOST = process.env.HOST ?? "127.0.0.1";
const OUT_DIR = path.resolve(process.env.SUBTUBE_OUT_DIR ?? "out");
const MAX_BODY = 64 * 1024;
/** cycle1223.com/logs 용 비밀값. 비어 있으면 /api/ops/* 는 404 이고 요청 기록도 남기지 않는다. */
const OPS_TOKEN = process.env.OPS_TOKEN ?? "";
const opsLog = OPS_TOKEN ? new OpsLog(path.join(config.dataDir, "ops")) : null;
const bots = opsLog ? new BotClassifier(new RangeCache(path.join(config.dataDir, "cache", "bot-ranges"))) : null;
/** release.sh 가 dist/VERSION 에 적은 릴리스 이름. */
const VERSION = (() => {
  try {
    return readFileSync(new URL("./VERSION", import.meta.url), "utf8").trim();
  } catch {
    return "dev";
  }
})();

if (SENTRY_ENABLED) {
  // 오류만 보낸다. 기본 통합(OpenTelemetry 기반 HTTP 계측 포함)은 켜지 않고, 오류 보고에 필요한 것만 고른다.
  Sentry.initWithoutDefaultIntegrations({
    ...sentryOptions,
    integrations: [
      Sentry.eventFiltersIntegration(),
      Sentry.functionToStringIntegration(),
      Sentry.linkedErrorsIntegration(),
      Sentry.dedupeIntegration(),
      Sentry.nodeContextIntegration(),
      Sentry.contextLinesIntegration(),
      Sentry.onUncaughtExceptionIntegration(),
      Sentry.onUnhandledRejectionIntegration(),
    ],
  });
}

const index = readIndex(OUT_DIR);
const home = index ? sessionVariants(index) : null;

/** 본문을 읽는다. 너무 크면 나머지는 읽고 버려서(소켓을 끊지 않고) 413 을 보낼 수 있게 한다. */
async function readBody(req: IncomingMessage): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size <= MAX_BODY) chunks.push(chunk as Buffer);
  }
  return size > MAX_BODY ? null : Buffer.concat(chunks);
}

/** 프록시(cloudflared) 뒤라도 라우트가 보는 URL 은 공개 주소 기준이다. Next 도 같은 방식으로 req.url 을 만들었다. */
function toRequest(req: IncomingMessage, body: Buffer | null): Request {
  // 요청 대상이 "//다른호스트/..." 여도 공개 주소 아래 경로로만 본다.
  const url = new URL(config.baseUrl);
  const raw = (req.url ?? "/").replace(/^\/+/, "/");
  const q = raw.indexOf("?");
  url.pathname = q < 0 ? raw : raw.slice(0, q);
  url.search = q < 0 ? "" : raw.slice(q);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) for (const x of v) headers.append(k, x);
    else if (v !== undefined) headers.set(k, v);
  }
  return new Request(url, { method: req.method, headers, body: body && body.length ? new Uint8Array(body) : undefined });
}

async function send(res: ServerResponse, r: Response) {
  const headers: Record<string, string | string[]> = {};
  r.headers.forEach((v, k) => {
    if (k !== "set-cookie") headers[k] = v;
  });
  const cookies = r.headers.getSetCookie();
  if (cookies.length) headers["set-cookie"] = cookies;
  const body = r.body ? Buffer.from(await r.arrayBuffer()) : null;
  if (body) headers["content-length"] = String(body.length);
  res.writeHead(r.status, headers);
  res.end(body);
}

async function api(req: IncomingMessage, res: ServerResponse, pathname: string) {
  const route = routes.get(pathname);
  const method = (req.method ?? "GET") as "GET" | "POST" | "PUT" | "DELETE";
  const handler = route?.[method === ("HEAD" as string) ? "GET" : method];
  if (!route) return send(res, Response.json({ error: "not_found" }, { status: 404 }));
  if (!handler) return send(res, new Response(null, { status: 405, headers: { Allow: Object.keys(route).join(", ") } }));
  const body = method === "GET" ? null : await readBody(req);
  if (method !== "GET" && body === null) return send(res, Response.json({ error: "too_large" }, { status: 413 }));
  try {
    await send(res, await handler(toRequest(req, body)));
  } catch (e) {
    // 라우트가 처리하지 못한 오류만 Sentry 로(예전 instrumentation 의 onRequestError 와 같은 범위).
    console.error(e);
    if (SENTRY_ENABLED) Sentry.captureException(e);
    if (!res.headersSent) await send(res, Response.json({ error: "server_error", message: "문제가 생겼어요. 잠시 후 다시 시도해 주세요." }, { status: 500 }));
  }
}

async function page(req: IncomingMessage, res: ServerResponse, pathname: string) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    return res.end();
  }
  if ((pathname === "/" || pathname === "/index.html") && home) {
    const loggedIn = isMockMode() || (await decodeSession(readCookie(toRequest(req, null), SESSION_COOKIE))) !== null;
    const html = loggedIn ? home.in : home.out;
    res.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-cache, no-store, must-revalidate",
      "content-length": Buffer.byteLength(html),
      vary: "Cookie",
    });
    return res.end(req.method === "HEAD" ? undefined : html);
  }
  const f = resolveStatic(OUT_DIR, pathname);
  if (!f) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    return res.end("not found");
  }
  res.writeHead(f.status, { "content-type": f.type, "cache-control": f.cacheControl });
  if (req.method === "HEAD") return res.end();
  // 받는 쪽이 끊으면 파일도 닫는다(pipe 는 닫지 않아서 파일 핸들이 샌다).
  await pipeline(createReadStream(f.file), res).catch(() => res.destroy());
}

/** 배포 확인용. 이 기계 안에서 직접 부른 요청만 받는다(cloudflared 를 거친 요청에는 CF-Connecting-IP 가 붙는다). */
function healthz(req: IncomingMessage, res: ServerResponse) {
  const proxied = ["cf-connecting-ip", "cf-ray", "x-forwarded-for", "cdn-loop"].some((h) => req.headers[h] !== undefined);
  const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "") && !proxied;
  if (!local) return send(res, Response.json({ error: "not_found" }, { status: 404 }));
  return send(res, Response.json(health()));
}

function health() {
  const mem = process.memoryUsage();
  return {
    ok: true,
    version: VERSION,
    ui: !!home,
    uptimeS: Math.round(process.uptime()),
    rssMB: Math.round(mem.rss / 1048576),
    heapMB: Math.round(mem.heapUsed / 1048576),
    quota: quotaMeter.today(),
  };
}

const opsDeps = {
  token: OPS_TOKEN,
  health,
  query: (from: number, to: number) => opsLog!.query(from, to),
};

/**
 * 응답이 끝나거나 연결이 끊긴 뒤 한 줄을 남긴다(끊겼으면 status 0). 세션 확인(HMAC)과 봇 검증(DNS, IP 대역)도
 * 응답이 나간 뒤에 한다. 쿠키·UA·IP 원문은 여기서 필드로 바꾸고 버린다. IP 는 cloudflared 가 붙인 cf-connecting-ip
 * (서버는 127.0.0.1 에서만 받으므로 모든 요청이 터널을 거친다), 없으면 소켓 주소.
 */
function track(req: IncomingMessage, res: ServerResponse, pathname: string, counter: { units: number }) {
  const ts = Date.now();
  const start = performance.now();
  res.once("close", () => {
    const durMs = Math.round(performance.now() - start);
    const status = res.writableFinished ? res.statusCode : 0;
    const row: OpsRow = {
      ts,
      method: normMethod(req.method),
      path: normalizePath(pathname),
      status,
      durMs,
      country: countryOf(req.headers["cf-ipcountry"]),
      platform: platformOf(req.headers["user-agent"]),
      user: null,
      units: counter.units,
      bot: null,
    };
    const ua = req.headers["user-agent"];
    const ip = req.headers["cf-connecting-ip"];
    const cookie = cookieValue(req.headers.cookie, SESSION_COOKIE);
    Promise.all([
      // 연결을 해제한 계정의 세션(해제 요청 자신도)에는 사용자 표시를 남기지 않는다.
      cookie
        ? decodeSession(cookie).then(async (s) => (row.user = s && (await storeExists(s.sub)) ? userTag(s.sub, OPS_TOKEN) : null))
        : null,
      bots!.classify(ua, (Array.isArray(ip) ? ip[0] : ip) ?? req.socket.remoteAddress).then((b) => {
        row.bot = b; // 사람이면 null 을 그대로 적는다(필드가 없는 줄은 봇 구분 이전 줄)
        if (!b) return;
        if (row.platform !== "android") row.platform = "bot";
      }),
    ])
      .catch(() => undefined)
      .finally(() => opsLog!.record(row));
  });
}

const route = (req: IncomingMessage, res: ServerResponse, pathname: string) =>
  pathname === "/api" || pathname.startsWith("/api/") ? api(req, res, pathname) : page(req, res, pathname);

const server = createServer((req, res) => {
  // 경로만 쓴다. "//host:99999" 같은 이상한 요청 대상도 서버를 죽이지 않게 직접 자른다.
  const raw = req.url ?? "/";
  if (!raw.startsWith("/")) {
    res.writeHead(400);
    return void res.end();
  }
  const pathname = raw.split("?")[0].replace(/\/{2,}/g, "/");
  if (pathname === "/healthz") return void healthz(req, res);
  let work: Promise<unknown>;
  if (pathname === "/api/ops" || pathname.startsWith(OPS_PREFIX)) work = handleOps(toRequest(req, null), opsDeps).then((r) => send(res, r));
  else if (!opsLog) work = route(req, res, pathname);
  else {
    const counter = { units: 0 };
    track(req, res, pathname, counter);
    work = withUnits(counter, () => route(req, res, pathname));
  }
  work.catch((e) => {
    console.error(e);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});

// 예전 평문 토큰 파일을 요청을 받기 전에 한 번 암호화한다(예전 instrumentation.ts 와 같다).
const n = await encryptExistingTokens();
if (n) console.log(`[subtube] encrypted OAuth tokens in ${n} user file(s)`);
if (opsLog) {
  process.once("exit", () => opsLog.flushSync());
  setOpsForgetter({
    mark: (sub) => opsLog.markForgotten(userTag(sub, OPS_TOKEN)),
    erase: () => opsLog.eraseForgotten(),
  });
  opsLog.startPruning();
  // 데이터센터 대역을 미리 받아 둔다(디스크에 있으면 그것을 쓴다)
  void bots!.warmUp();
}
if (!home) console.warn(`[subtube] ${OUT_DIR}/index.html 이 없어 UI 를 내보내지 않습니다(API 만 동작)`);

server.listen(PORT, HOST, () => console.log(`[subtube] listening on http://${HOST}:${PORT} (ui: ${home ? OUT_DIR : "none"})`));

if (!isMockMode()) {
  // Google 에서 권한을 철회한 계정을 찾아 지우고(lib/accountSweep.ts), 메모리에 남은 것을 치운다.
  const sweeper = new AccountSweeper({ list: listAccounts, read: readAccount, check: checkAuthorization, remove: deleteAccount });
  let sweeping = false;
  const sweep = async () => {
    if (sweeping) return;
    sweeping = true;
    try {
      const r = await sweeper.sweep();
      if (r.deleted || r.failed) console.log(`[account] sweep deleted=${r.deleted} unchecked=${r.failed}`);
      await sweepMemory();
    } catch (e) {
      console.error("[account] sweep:", (e as Error).message);
    } finally {
      sweeping = false;
    }
  };
  void sweep();
  setInterval(sweep, SWEEP_EVERY_MS).unref();
}

for (const sig of ["SIGTERM", "SIGINT"] as const) {
  process.once(sig, () => {
    // 진행 중인 요청을 마치고 끝낸다. 캐시 저장(lib/diskCache)은 자기 신호 처리기에서 한다.
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
