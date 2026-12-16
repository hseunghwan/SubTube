// 예전 Next 서버와 새 Node 서버가 같은 요청에 같은 응답(상태, Location, Set-Cookie, JSON 본문)을 주는지 비교한다.
// YouTube·Google 은 fake-upstream.mjs 가 흉내 내고, 사용자 데이터는 setup.mjs 가 만든 가짜 사용자다(실제 데이터를 쓰지 않는다).
// 예전 서버가 먼저 돌면서 사용자 파일을 암호화하고, 새 서버는 그 파일 사본으로 시작한다(예전 형식을 그대로 읽는지 확인).
//
//   node scripts/parity/run.mjs --old <Next standalone 폴더(server.js)> --new <저장소 루트(dist/server.mjs, out/)>
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (k) => process.argv[process.argv.indexOf(k) + 1];
const OLD = path.resolve(arg("--old")), NEW = path.resolve(arg("--new"));
const work = mkdtempSync(path.join(tmpdir(), "subtube-parity-"));
const fixture = path.join(work, "fixture");
await run("node", [path.join(here, "setup.mjs"), fixture, "1", "8", "8"]);
const tokenKey = randomBytes(32).toString("base64");
const cookie = JSON.parse(readFileSync(path.join(fixture, "cookies.json"), "utf8"))[0];

function run(cmd, args, opts = {}) {
  return new Promise((ok, fail) => spawn(cmd, args, { stdio: "ignore", ...opts }).on("exit", (c) => (c === 0 ? ok() : fail(new Error(`${cmd} ${c}`)))));
}

async function start(kind, dataDir, port) {
  const env = {
    ...process.env, NODE_ENV: "production", PORT: String(port), HOSTNAME: "127.0.0.1", HOST: "127.0.0.1",
    GOOGLE_CLIENT_ID: "parity-client", GOOGLE_CLIENT_SECRET: "parity-secret", SUBTUBE_BASE_URL: `http://127.0.0.1:${port}`,
    SUBTUBE_ALLOWED_EMAILS: "*", SUBTUBE_DATA_DIR: dataDir, SUBTUBE_TOKEN_KEY: tokenKey,
    NODE_OPTIONS: `--import=${path.join(here, "fake-upstream.mjs")}`, NEXT_PUBLIC_SENTRY_DSN: "", NEXT_PUBLIC_GA_ID: "G-PARITY",
  };
  const child = kind === "old"
    ? spawn("node", ["server.js"], { cwd: OLD, env, stdio: "ignore" })
    : spawn("node", ["dist/server.mjs"], { cwd: NEW, env: { ...env, SUBTUBE_OUT_DIR: path.join(NEW, "out") }, stdio: "ignore" });
  for (let i = 0; i < 100; i++) {
    try { await fetch(`http://127.0.0.1:${port}/api/status`); return child; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error(`${kind} server did not start`);
}

const stop = (child) => new Promise((r) => { child.once("exit", r); child.kill("SIGTERM"); });

function normCookie(c) {
  const [pair, ...attrs] = c.split("; ");
  const name = pair.slice(0, pair.indexOf("="));
  let value = decodeURIComponent(pair.slice(name.length + 1));
  if (name === "sf_session" && value) {
    // 만료 시각(exp)만 다르다. 나머지 내용과 서명 형식을 비교한다.
    const p = JSON.parse(Buffer.from(value.split(".")[0], "base64url").toString());
    value = `session(sub=${p.sub},email=${p.email},mac=${value.split(".")[1].length}chars)`;
  }
  if (name === "oauth_state" && value) value = "<state>";
  return [`${name}=${value}`, ...attrs.map((a) => (a.startsWith("Expires=") && !a.includes("1970") ? "Expires=<future>" : a))].join("; ");
}

async function call(base, step, jar) {
  const headers = { ...(step.headers ?? {}) };
  if (step.cookies) headers.cookie = step.cookies(jar);
  const r = await fetch(base + step.path, { method: step.method ?? "GET", headers, body: step.body, redirect: "manual" });
  const setCookies = r.headers.getSetCookie();
  for (const c of setCookies) { const [pair] = c.split("; "); const i = pair.indexOf("="); jar[pair.slice(0, i)] = pair.slice(i + 1); }
  const location = r.headers.get("location");
  if (location) jar.location = location;
  const ct = r.headers.get("content-type") ?? "";
  const text = await r.text();
  return {
    status: r.status,
    location: location
      ?.replace(/^http:\/\/127\.0\.0\.1:\d+/, "<base>")
      .replace(/127\.0\.0\.1%3A\d+/g, "<host>")
      .replace(/(state|code)=[^&#]+/g, "$1=<$1>"),
    setCookie: setCookies.map(normCookie).sort(),
    cacheControl: r.headers.get("cache-control")?.includes("no-store") ? "no-store" : undefined,
    body: ct.includes("json") ? JSON.parse(text) : undefined,
  };
}

const verifier = randomBytes(32).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");
const session = () => `sf_session=${cookie}`;
const sameOrigin = (port) => ({ origin: `http://127.0.0.1:${port}`, "content-type": "application/json" });
const steps = (port) => [
  { name: "status, logged out" , path: "/api/status" },
  { name: "status, bad cookie", path: "/api/status", headers: { cookie: "sf_session=abc.def" } },
  { name: "status", path: "/api/status", cookies: session },
  { name: "channels", path: "/api/channels", cookies: session },
  { name: "feed", path: "/api/feed?kind=video&shorts=0", cookies: session },
  { name: "feed, bad kind", path: "/api/feed?kind=nope", cookies: session },
  { name: "feed, shorts only (most candidates filtered out)", path: "/api/feed?kind=short&shorts=1&limit=60", cookies: session },
  { name: "feed, all kinds, deep cursor", path: "/api/feed?kind=all&shorts=1&limit=60&cursor=" + encodeURIComponent("2026-12-08T00:00:00.000Z|zzz"), cookies: session },
  { name: "feed, page 2", path: "/api/feed?kind=video&shorts=0&limit=60&cursor=" + encodeURIComponent("2026-12-10T00:00:00.000Z|zzz"), cookies: session },
  { name: "feed, logged out", path: "/api/feed?kind=video" },
  { name: "settings", path: "/api/settings", method: "PUT", cookies: session, headers: sameOrigin(port), body: JSON.stringify({ hideShorts: false }) },
  { name: "settings, cross-origin", path: "/api/settings", method: "PUT", cookies: session, headers: { origin: "https://evil.example", "content-type": "application/json" }, body: "{}" },
  { name: "search history add", path: "/api/search-history", method: "POST", cookies: session, headers: sameOrigin(port), body: JSON.stringify({ q: "parity" }) },
  { name: "search history", path: "/api/search-history", cookies: session },
  { name: "rating", path: "/api/rating?id=dQw4w9WgXcQ", cookies: session },
  { name: "save sheet", path: "/api/playlists?video=dQw4w9WgXcQ", cookies: session },
  { name: "pinned comment", path: "/api/pinned?video=dQw4w9WgXcQ&channel=UCbench00001xxxxxxxxxxxx", cookies: session },
  { name: "rate like", path: "/api/rating", method: "POST", cookies: session, headers: sameOrigin(port), body: JSON.stringify({ id: "dQw4w9WgXcQ", rating: "like" }) },
  { name: "web login", path: "/api/auth/login", headers: { referer: `http://127.0.0.1:${port}/?utm_source=parity&x=1` } },
  { name: "web callback, state mismatch", path: "/api/auth/callback?code=c&state=wrong", cookies: (j) => `oauth_state=${j.oauth_state}` },
  { name: "web login again", path: "/api/auth/login" },
  { name: "web callback", path: "/api/auth/callback?code=c&state=", fill: (j) => `/api/auth/callback?code=c&state=${j.oauth_state}`, cookies: (j) => `oauth_state=${j.oauth_state}; oauth_utm=${j.oauth_utm ?? ""}` },
  { name: "web callback, denied", path: "/api/auth/callback?error=access_denied" },
  { name: "app login", path: `/api/auth/login?app=${challenge}` },
  { name: "app callback", path: "", fill: (j) => `/api/auth/callback?code=c&state=${j.oauth_state}`, cookies: (j) => `oauth_state=${j.oauth_state}; oauth_app=${j.oauth_app}` },
  { name: "app exchange", path: "/api/auth/app-exchange", headersFrom: (j) => ({ "x-subtube-code": new URLSearchParams(j.location.split("?")[1].split("#")[0]).get("code"), "x-subtube-verifier": verifier }) },
  { name: "app exchange, reused code", path: "/api/auth/app-exchange", headersFrom: () => ({ "x-subtube-code": "used", "x-subtube-verifier": verifier }) },
  { name: "app login, bad challenge", path: "/api/auth/login?app=short" },
  { name: "logout", path: "/api/auth/logout", method: "POST", cookies: session, headers: sameOrigin(port) },
  { name: "account delete, cross-origin", path: "/api/account", method: "DELETE", cookies: session, headers: { origin: "https://evil.example" } },
];

async function record(kind, dataDir, port) {
  const child = await start(kind, dataDir, port);
  const jar = {}, out = [];
  try {
    for (const s of steps(port)) {
      const step = { ...s, path: s.fill ? s.fill(jar) : s.path, headers: { ...(s.headers ?? {}), ...(s.headersFrom ? s.headersFrom(jar) : {}) } };
      out.push([s.name, await call(`http://127.0.0.1:${port}`, step, jar)]);
    }
  } finally {
    await stop(child);
  }
  return out;
}

// 예전 서버를 한 번 띄웠다 내려서 사용자 파일을 예전 코드로 암호화한다. 두 서버 모두 그 사본에서 시작한다.
await stop(await start("old", fixture, 3470));
const oldDir = path.join(work, "old"), newDir = path.join(work, "new");
cpSync(fixture, oldDir, { recursive: true });
cpSync(fixture, newDir, { recursive: true });
if (!readFileSync(path.join(fixture, "users", "100000000000.json"), "utf8").includes("tokensEnc")) throw new Error("fixture was not encrypted by the old server");
const oldRes = await record("old", oldDir, 3471);
const newRes = await record("new", newDir, 3472);

// 두 서버가 똑같이 실패해도 "같다"가 되므로, 핵심 단계는 성공했는지도 확인한다.
const expect = {
  "status": (r) => r.body?.loggedIn === true,
  "feed": (r) => r.status === 200 && r.body.videos.length > 0,
  // 50개 넘는 후보를 두 묶음 이상 꺼내야 채워지는 페이지
  "feed, all kinds, deep cursor": (r) => r.status === 200 && r.body.videos.length === 60,
  "feed, page 2": (r) => r.status === 200 && r.body.videos.length === 60,
  "web callback": (r) => r.status === 307 && r.setCookie.some((c) => c.startsWith("sf_session=session(sub=100000000000")),
  "app callback": (r) => r.status === 307 && r.location.startsWith("intent://auth?code=<code>#Intent;scheme=subtube;package=com.cycle1223.subtube;end"),
  "app exchange": (r) => r.status === 307 && r.setCookie.some((c) => c.startsWith("sf_session=session(sub=100000000000")),
  "app exchange, reused code": (r) => r.status === 307 && r.location.endsWith("/?auth_error=app_exchange"),
  "settings, cross-origin": (r) => r.status === 403,
};
let failed = 0;
for (const [name, ok] of Object.entries(expect)) {
  for (const [label, res] of [["old", oldRes], ["new", newRes]]) {
    const r = res.find(([n]) => n === name)?.[1];
    if (!r || !ok(r)) { failed++; console.log(`FAIL  ${label} ${name}: ${JSON.stringify(r)}`); }
  }
}
for (let i = 0; i < oldRes.length; i++) {
  const [name, a] = oldRes[i], [, b] = newRes[i];
  if (isDeepStrictEqual(a, b)) { console.log(`ok    ${name}`); continue; }
  failed++;
  console.log(`DIFF  ${name}\n  old: ${JSON.stringify(a)}\n  new: ${JSON.stringify(b)}`);
}
console.log(`${oldRes.length - failed}/${oldRes.length} match`);
process.exit(failed ? 1 : 0);
