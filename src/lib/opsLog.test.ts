// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { addRequestUnits, countryOf, MAX_ROWS, normalizePath, normMethod, OpsLog, platformOf, userTag, withUnits, type OpsRow } from "./opsLog.ts";

const row = (ts: number, extra: Partial<OpsRow> = {}): OpsRow => ({
  ts, method: "GET", path: "/api/feed", status: 200, durMs: 3, country: "KR", platform: "web", user: null, units: 0, ...extra,
});
const tmp = () => mkdtemp(path.join(tmpdir(), "subtube-ops-"));

test("path keeps route names and replaces IDs, encoded text and build hashes", () => {
  assert.equal(normalizePath("/"), "/");
  assert.equal(normalizePath("/api/feed"), "/api/feed");
  assert.equal(normalizePath("/api/feed?kind=video&q=secret"), "/api/feed");
  assert.equal(normalizePath("/api/search-history"), "/api/search-history");
  assert.equal(normalizePath("/watch"), "/watch");
  assert.equal(normalizePath("/watch/dQw4w9WgXcQ"), "/watch/:id");
  assert.equal(normalizePath("/api/channel/UCbench00001xxxxxxxxxxxx"), "/api/channel/:id");
  assert.equal(normalizePath("/u/me%40example.com"), "/u/:id");
  assert.equal(normalizePath("/user/someone@example.com"), "/user/:id");
  assert.equal(normalizePath("/_next/static/chunks/a1b2.js"), "/_next/*");
  assert.equal(normalizePath("/manifest.webmanifest"), "/manifest.webmanifest");
  assert.equal(normalizePath("/.env"), "/:id");
  assert.equal(normalizePath("/a/b/c/d/e/f/g/h"), "/a/b/c/d/e/f/*");
  assert.equal(normalizePath("/channels/"), "/channels/");
});

test("method, platform and country keep only known shapes", () => {
  assert.equal(normMethod("GET"), "GET");
  assert.equal(normMethod("PROPFIND"), "OTHER");
  assert.equal(normMethod(undefined), "OTHER");
  const chrome = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
  assert.equal(platformOf(chrome), "web");
  assert.equal(platformOf(`${chrome} SubtubeAndroid/1.4.0`), "android");
  assert.equal(platformOf("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), "bot");
  assert.equal(platformOf("curl/8.7.1"), "bot");
  assert.equal(platformOf(undefined), null);
  assert.equal(countryOf("KR"), "KR");
  assert.equal(countryOf("T1"), "T1");
  assert.equal(countryOf("kr"), null);
  assert.equal(countryOf("1.2.3.4"), null);
  assert.equal(countryOf(undefined), null);
});

test("user tag is u_ + 8 hex chars, salted with the ops token", () => {
  const a = userTag("100000000000", "token-a");
  assert.match(a, /^u_[0-9a-f]{8}$/);
  assert.equal(userTag("100000000000", "token-a"), a);
  assert.notEqual(userTag("100000000000", "token-b"), a);
  assert.ok(!a.includes("100000000000"));
});

test("units count only inside the request that spent them", async () => {
  const c1 = { units: 0 }, c2 = { units: 0 };
  addRequestUnits(5); // 요청 밖: 버린다
  await Promise.all([
    withUnits(c1, async () => {
      addRequestUnits(1);
      await new Promise((r) => setTimeout(r, 5));
      addRequestUnits(50);
    }),
    withUnits(c2, async () => {
      await new Promise((r) => setTimeout(r, 1));
      addRequestUnits(1);
    }),
  ]);
  assert.equal(c1.units, 51);
  assert.equal(c2.units, 1);
});

test("rows go to one file per UTC day and come back newest first within [from, to)", async () => {
  const dir = await tmp();
  const log = new OpsLog(dir);
  const d1 = Date.parse("2026-12-14T23:59:59Z"), d2 = Date.parse("2026-12-15T00:00:00Z");
  log.record(row(d1));
  log.record(row(d2 + 10));
  log.record(row(d2, { status: 0 })); // 늦게 끝난 요청: 파일 안 순서가 뒤섞인다
  await log.flush();
  assert.deepEqual((await readdir(dir)).sort(), ["requests-2026-12-14.jsonl", "requests-2026-12-15.jsonl"]);
  const all = await log.query(d1, d2 + 11);
  assert.deepEqual(all.rows.map((r) => r.ts), [d2 + 10, d2, d1]);
  assert.equal(all.truncated, false);
  assert.deepEqual((await log.query(d1, d2)).rows.map((r) => r.ts), [d1]); // to 는 포함하지 않는다
  // 아직 파일에 쓰지 않은 줄도 조회에 나온다
  log.record(row(d2 + 15));
  assert.equal((await log.query(d2, d2 + 16)).rows[0].ts, d2 + 15);
});

test("query keeps the newest MAX_ROWS rows and says it was truncated", async () => {
  const dir = await tmp();
  const t = Date.parse("2026-12-10T00:00:00Z");
  const lines = (start: number, n: number) => Array.from({ length: n }, (_, i) => JSON.stringify(row(start + i))).join("\n") + "\n";
  await writeFile(path.join(dir, "requests-2026-12-10.jsonl"), lines(t, 10));
  await writeFile(path.join(dir, "requests-2026-12-11.jsonl"), lines(t + 86_400_000, MAX_ROWS) + "{broken\n");
  const log = new OpsLog(dir);
  const r = await log.query(t, t + 2 * 86_400_000);
  assert.equal(r.rows.length, MAX_ROWS);
  assert.equal(r.truncated, true);
  assert.equal(r.rows[0].ts, t + 86_400_000 + MAX_ROWS - 1);
  // 꼭 맞으면 잘리지 않은 것이다
  const exact = await log.query(t + 86_400_000, t + 2 * 86_400_000);
  assert.equal(exact.rows.length, MAX_ROWS);
  assert.equal(exact.truncated, false);
});

test("files whose whole day is older than 30 days are removed", async () => {
  const dir = await tmp();
  for (const d of ["2026-11-15", "2026-11-16", "2026-11-17", "2026-12-16"]) await writeFile(path.join(dir, `requests-${d}.jsonl`), "");
  await writeFile(path.join(dir, "other.txt"), "keep");
  await new OpsLog(dir).prune(Date.parse("2026-12-16T12:00:00Z"));
  // 11-16 은 11-17 00:00 에 끝나고, 30일 전(11-16 12:00)보다 늦게 끝나므로 남는다
  assert.deepEqual((await readdir(dir)).sort(), ["other.txt", "requests-2026-11-16.jsonl", "requests-2026-11-17.jsonl", "requests-2026-12-16.jsonl"]);
});

test("a failing disk never throws into the caller and is reported once", async () => {
  const dir = await tmp();
  await writeFile(path.join(dir, "ops"), "a file, not a folder");
  const log = new OpsLog(path.join(dir, "ops"));
  const errors: unknown[] = [];
  const orig = console.error;
  console.error = (...a: unknown[]) => void errors.push(a);
  try {
    log.record(row(Date.now()));
    await log.flush();
    log.record(row(Date.now()));
    await log.flush();
    log.flushSync();
  } finally {
    console.error = orig;
  }
  assert.equal(errors.length, 1);
});

test("stored lines hold only the contract fields", async () => {
  const dir = await tmp();
  const log = new OpsLog(dir);
  const t = Date.parse("2026-12-16T01:00:00Z");
  log.record(row(t, { user: "u_1a2b3c4d", units: 2 }));
  log.flushSync();
  const line = JSON.parse((await readFile(path.join(dir, "requests-2026-12-16.jsonl"), "utf8")).trim());
  assert.deepEqual(Object.keys(line).sort(), ["country", "durMs", "method", "path", "platform", "status", "ts", "units", "user"]);
  log.record(row(t + 1, { platform: "bot", bot: { name: "GPTBot", org: "OpenAI", verified: false } }));
  log.flushSync();
  const bot = JSON.parse((await readFile(path.join(dir, "requests-2026-12-16.jsonl"), "utf8")).trim().split("\n")[1]);
  assert.deepEqual(bot.bot, { name: "GPTBot", org: "OpenAI", verified: false });
  assert.equal((await log.query(t, t + 2)).rows[0].bot?.name, "GPTBot");
  // 사람은 bot: null 을 적는다(필드가 없으면 봇 구분 이전 줄)
  log.record(row(t + 2, { bot: null }));
  log.flushSync();
  const rows = (await log.query(t, t + 3)).rows;
  assert.equal(rows[0].bot, null);
  assert.ok("bot" in rows[0] && !("bot" in rows[2]));
});

test("forgetting a user clears the tag up to the deletion, keeps later rows, and survives a restart", async () => {
  const dir = await tmp();
  const t = Date.parse("2026-12-15T12:00:00Z");
  const gone = "u_aaaaaaaa", other = "u_bbbbbbbb";
  const log = new OpsLog(dir);
  log.record(row(t - 86_400_000, { user: gone }));
  log.record(row(t - 5, { user: gone }));
  log.record(row(t - 4, { user: other }));
  await log.flush();
  await log.markForgotten(gone, t);
  // 지우기 전에 서버가 꺼졌다 켜져도 목록이 디스크에 있어 정리 때 지운다.
  const again = new OpsLog(dir);
  again.record(row(t - 1, { user: gone })); // 삭제와 겹친 요청
  again.record(row(t + 10, { user: gone })); // 다시 가입한 뒤
  await again.prune(t + 1000);
  const users = async () => (await again.query(0, t + 100).catch(() => assert.fail())).rows.map((r) => r.user);
  assert.deepEqual(await users(), [gone, null, other, null, null]);
  assert.ok((await readdir(dir)).includes("forget.json"), "겹친 요청을 위해 한 번 더 훑는다");
  await again.prune(t + 6 * 3600_000);
  assert.deepEqual((await readdir(dir)).sort(), ["requests-2026-12-14.jsonl", "requests-2026-12-15.jsonl"]);
});

test("deploy/linux/delete-account.sh deletes one account by email and its tag in the records", async () => {
  const dir = await tmp();
  const ops = path.join(dir, "ops"), users = path.join(dir, "users"), env = path.join(dir, "env"), secret = "s".repeat(40);
  await mkdir(users);
  await writeFile(env, `OPS_TOKEN="${secret}"\n`);
  for (const [sub, email] of [["1", "me@example.com"], ["2", "other@example.com"]]) {
    await writeFile(path.join(users, `${sub}.json`), JSON.stringify({ email }));
  }
  const t = Date.now();
  const log = new OpsLog(ops);
  log.record(row(t - 2, { user: userTag("1", secret) }));
  log.record(row(t - 1, { user: userTag("2", secret) }));
  await log.flush();
  const run = (email: string) =>
    execFileSync("bash", [path.join(import.meta.dirname, "../../deploy/linux/delete-account.sh"), email], {
      env: { ...process.env, DATA: dir, ENV_FILE: env, SYSTEMCTL: "true" },
      stdio: "pipe",
    });
  assert.throws(() => run("nobody@example.com"));
  assert.deepEqual((await readdir(users)).sort(), ["1.json", "2.json"]);
  run("Me@Example.com");
  assert.deepEqual(await readdir(users), ["2.json"]);
  const again = new OpsLog(ops); // 다시 뜬 서버
  await again.prune(Date.now());
  assert.deepEqual((await again.query(0, Date.now() + 1)).rows.map((r) => r.user), [userTag("2", secret), null]);
});
