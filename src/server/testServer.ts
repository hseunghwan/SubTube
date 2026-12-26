// 시험용: 실제 서버(src/server/main.ts)를 묶어 띄우고 밖으로 나가는 fetch 만 가짜로 바꾼다.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SECRET = "session-secret-for-tests";

/** dir: 임시 폴더. accounts: 계정 번호 → 계정 파일. fetchModule: globalThis.fetch 를 바꾸는 모듈의 소스. */
export async function startTestServer(dir: string, accounts: Record<string, unknown>, fetchModule: string) {
  const users = path.join(dir, "data", "users");
  mkdirSync(users, { recursive: true });
  for (const [sub, data] of Object.entries(accounts)) writeFileSync(path.join(users, `${sub}.json`), JSON.stringify(data));
  const fake = path.join(dir, "fake.mjs");
  writeFileSync(fake, fetchModule);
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
  const base = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, ["--import", fake, out], {
    cwd: dir,
    env: {
      ...process.env,
      PORT: String(port),
      SUBTUBE_BASE_URL: base,
      SUBTUBE_DATA_DIR: path.join(dir, "data"),
      SUBTUBE_ALLOWED_EMAILS: "*",
      SUBTUBE_SESSION_SECRET: SECRET,
      GOOGLE_CLIENT_ID: "id",
      GOOGLE_CLIENT_SECRET: "secret",
    },
  });
  let log = "";
  server.stdout.on("data", (d) => (log += d));
  server.stderr.on("data", (d) => (log += d));
  const up = () => fetch(`${base}/healthz`).then(() => true, () => false);
  for (let i = 0; i < 200 && !(await up()); i++) await new Promise((r) => setTimeout(r, 50));
  assert.ok(await up(), log);

  const cookie = (sub: string) => {
    const p = Buffer.from(JSON.stringify({ sub, email: "someone@example.com", exp: Date.now() + 86_400_000 })).toString("base64url");
    return `sf_session=${p}.${createHmac("sha256", SECRET).update(p).digest("base64url")}`;
  };
  return {
    base,
    log: () => log,
    stop: () => void server.kill("SIGKILL"),
    account: (sub: string) => JSON.parse(readFileSync(path.join(users, `${sub}.json`), "utf8")),
    /** sub 가 null 이면 로그인하지 않은 요청. */
    async call(sub: string | null, method: string, url: string, body?: unknown, headers: Record<string, string> = {}) {
      const res = await fetch(base + url, {
        method,
        headers: { ...(sub ? { cookie: cookie(sub) } : {}), origin: base, "content-type": "application/json", ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const json = await res.json().catch(() => null);
      return { status: res.status, error: json?.error, json };
    },
  };
}
