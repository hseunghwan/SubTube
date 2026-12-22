// 실제 서버를 묶어 띄우고 계정 삭제를 끝까지 확인한다. Google 만 가짜다(리프레시 토큰의 이름대로 답한다).
import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dir = mkdtempSync(path.join(tmpdir(), "subtube-account-"));
const data = path.join(dir, "data");
const users = path.join(data, "users");
const ops = path.join(data, "ops");
const DAY = 86_400_000;
const OPS_TOKEN = "ops-token-for-tests";
const SECRET = "session-secret-for-tests";
let base = "";
let server: ChildProcess;
let log = "";

const userFile = (sub: string) => path.join(users, `${sub}.json`);
const read = (sub: string) => JSON.parse(readFileSync(userFile(sub), "utf8"));
const tag = (sub: string) => "u_" + createHash("sha256").update(sub + OPS_TOKEN).digest("hex").slice(0, 8);
const cookie = (sub: string) => {
  const p = Buffer.from(JSON.stringify({ sub, email: `${sub}@example.com`, exp: Date.now() + DAY })).toString("base64url");
  return { cookie: `sf_session=${p}.${createHmac("sha256", SECRET).update(p).digest("base64url")}` };
};
async function until(what: string, ok: () => boolean) {
  for (let i = 0; i < 200; i++) {
    if (ok()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`${what}\n${log}`);
}

const account = (refreshToken: string | null, extra = {}) => ({
  email: "someone@example.com",
  ...(refreshToken ? { tokens: { accessToken: "old", refreshToken, expiresAt: Date.now() + 3600_000 } } : {}),
  channels: { fetchedAt: Date.now(), items: [] },
  extraChannels: [],
  selected: [],
  searchHistory: ['"authLostAt": 1'],
  settings: { playMode: "embed" },
  ...extra,
});

before(async () => {
  mkdirSync(users, { recursive: true });
  mkdirSync(ops, { recursive: true });
  const old = Date.now() - 4 * DAY;
  const files: Record<string, object> = {
    "100": account("good"),
    "101": account("revoked"), // 방금 철회: 표시만 하고 남긴다
    "102": account("revoked", { authLostAt: old }), // 유예가 끝남: 지운다
    "103": account("network", { authLostAt: old }), // 유예가 끝났지만 확인할 수 없음: 남긴다
    "104": account("busy", { authLostAt: old }), // 503
    "105": account("client", { authLostAt: old }), // 다른 OAuth 오류
    "106": account("good", { authLostAt: old }), // 다시 통함: 표시를 지운다
    "107": account("network"),
    "108": account(null), // 예전 버전이 토큰만 지운 파일
    "200": account("good"),
  };
  for (const [sub, v] of Object.entries(files)) writeFileSync(userFile(sub), JSON.stringify(v, null, 2));
  writeFileSync(userFile("109"), "{깨진 파일");
  const row = (user: string | null, ts: number) => JSON.stringify({ ts, method: "GET", path: "/api/feed", user });
  for (const back of [1, 20]) {
    const ts = Date.now() - back * DAY;
    writeFileSync(
      path.join(ops, `requests-${new Date(ts).toISOString().slice(0, 10)}.jsonl`),
      [row(tag("100"), ts), row(tag("102"), ts), row(tag("200"), ts), row(null, ts)].join("\n") + "\n",
    );
  }
  const google = path.join(dir, "google.mjs");
  writeFileSync(
    google,
    `let n = 0;
    const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    globalThis.fetch = async (url, init) => {
      const u = new URL(String(url));
      if (u.hostname === "oauth2.googleapis.com" && u.pathname === "/token") {
        const t = new URLSearchParams(String(init.body)).get("refresh_token");
        if (t === "good") return json(200, { access_token: "new", expires_in: 3600 });
        if (t === "revoked") return json(400, { error: "invalid_grant", error_description: "Token has been expired or revoked." });
        if (t === "busy") return json(503, { error: "backend_error" });
        if (t === "client") return json(401, { error: "invalid_client" });
        throw new TypeError("fetch failed");
      }
      if (u.pathname === "/youtube/v3/playlists") return json(200, { items: [{ id: "PLsecret", snippet: { title: "목록 " + ++n } }] });
      return json(200, { items: [] });
    };`,
  );
  const out = path.join(dir, "server.mjs");
  const probe = createServer().listen(0, "127.0.0.1");
  await Promise.all([
    esbuild.build({
      entryPoints: [path.join(root, "src/server/main.ts")],
      outfile: out,
      bundle: true,
      platform: "node",
      format: "esm",
      target: "node24",
      alias: { "@": path.join(root, "src") },
      banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
      logLevel: "error",
    }),
    new Promise((r) => probe.once("listening", r)),
  ]);
  const port = (probe.address() as { port: number }).port;
  await new Promise((r) => probe.close(r));
  base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ["--import", google, out], {
    cwd: dir,
    env: {
      ...process.env,
      PORT: String(port),
      SUBTUBE_BASE_URL: base,
      SUBTUBE_DATA_DIR: data,
      SUBTUBE_ALLOWED_EMAILS: "*",
      SUBTUBE_SESSION_SECRET: SECRET,
      GOOGLE_CLIENT_ID: "id",
      GOOGLE_CLIENT_SECRET: "secret",
      OPS_TOKEN,
    },
  });
  server.stdout!.on("data", (d) => (log += d));
  server.stderr!.on("data", (d) => (log += d));
  // 서버는 뜨자마자 모든 계정을 한 번 확인한다.
  await until("첫 확인이 끝나지 않음", () => /\[account\] sweep/.test(log));
});

after(() => {
  server?.kill("SIGKILL");
  rmSync(dir, { recursive: true, force: true });
});

test("only an expired grace confirmed by a second invalid_grant deletes the account", () => {
  assert.match(log, /sweep deleted=1 unchecked=4/); // 103, 104, 105, 107
  assert.equal(existsSync(userFile("102")), false);
  assert.ok(Date.now() - read("101").authLostAt < 60_000, "처음 거절되면 시각만 적는다");
  assert.ok(read("101").tokensEnc, "유예 동안 데이터는 그대로다");
  for (const s of ["103", "104", "105"]) assert.ok(read(s).authLostAt, `${s} 는 확인하지 못해 남는다`);
  assert.equal(read("106").authLostAt, undefined);
  assert.equal(read("107").authLostAt, undefined, "네트워크 오류로는 표시하지 않는다");
  assert.ok(read("108").authLostAt, "토큰이 없는 계정도 유예를 거친다");
  assert.equal(readFileSync(userFile("109"), "utf8"), "{깨진 파일");
});

test("an account in its grace period looks signed out", async () => {
  const status = async (sub: string) => (await fetch(`${base}/api/status`, { headers: cookie(sub) })).json();
  assert.equal((await status("101")).loggedIn, false);
  assert.equal((await status("100")).loggedIn, true);
});

test("the backup skips accounts waiting for deletion, request records and old archives", () => {
  const dest = path.join(dir, "backups");
  mkdirSync(dest);
  const age = (name: string, hours: number) => {
    writeFileSync(path.join(dest, name), "");
    const t = (Date.now() - hours * 3600_000) / 1000;
    utimesSync(path.join(dest, name), t, t);
  };
  age("subtube-data-old.tar.gz", 5 * 24 - 1); // 다섯째 날 실행
  age("subtube-data-old.tar.gz.part", 5 * 24 - 1);
  age("subtube-data-recent.tar.gz", 4 * 24 + 1); // 넷째 날 실행
  execFileSync("bash", [path.join(root, "deploy/linux/backup.sh")], { env: { ...process.env, SRC: data, DEST: dest } });
  const names = readdirSync(dest);
  assert.ok(!names.some((n) => n.includes("old")), names.join());
  assert.ok(names.includes("subtube-data-recent.tar.gz"));
  const made = names.find((n) => /-\d{8}-\d{6}\.tar\.gz$/.test(n))!;
  const list = execFileSync("tar", ["-tzf", path.join(dest, made)], { encoding: "utf8" });
  for (const s of ["100", "107", "200"]) assert.match(list, new RegExp(`users/${s}\\.json`));
  for (const s of ["101", "103", "108"]) assert.doesNotMatch(list, new RegExp(`users/${s}\\.json`));
  assert.doesNotMatch(list, /ops|cache/);
});

test("disconnecting removes the file, the user tag in every request record, and closes other sessions", async () => {
  const h = cookie("100");
  const playlists = async () => (await fetch(`${base}/api/playlists?video=dQw4w9WgXcQ`, { headers: h })).text();
  assert.match(await playlists(), /목록 1/);
  assert.match(await playlists(), /목록 1/, "10분 동안 메모리에서 답한다");
  assert.equal((await fetch(`${base}/api/account`, { method: "DELETE", headers: h })).status, 200);
  assert.equal(existsSync(userFile("100")), false);
  const records = () => readdirSync(ops).filter((n) => n.endsWith(".jsonl")).map((n) => readFileSync(path.join(ops, n), "utf8")).join("");
  // 해제 요청 자신의 줄이 1초 뒤 쓰일 때까지 기다린다.
  await until("해제 요청이 기록되지 않음", () => /"path":"\/api\/account"/.test(records()));
  await until("사용자 표시가 남음", () => !records().includes(tag("100")) && !records().includes(tag("102")));
  assert.equal(records().match(new RegExp(tag("200"), "g"))!.length, 2, "다른 사용자의 표시는 그대로다");
  assert.match(records(), /"path":"\/api\/account"[^\n]*"user":null/);

  // 다른 기기에 남은 세션은 계정을 되살리지 못한다.
  const post = await fetch(`${base}/api/settings`, {
    method: "PUT",
    headers: { ...h, "content-type": "application/json" },
    body: JSON.stringify({ playMode: "embed" }),
  });
  assert.equal(post.status, 401);
  assert.equal(existsSync(userFile("100")), false);

  // 다시 가입해도 지우기 전의 재생목록이 메모리에서 나오지 않는다.
  writeFileSync(userFile("100"), JSON.stringify(account("good")));
  assert.match(await playlists(), /목록 2/);
});
