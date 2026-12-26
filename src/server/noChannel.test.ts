// YouTube 채널이 없는 계정의 재생목록. 실제 서버를 묶어 띄우고 Google 만 가짜로 답한다(액세스 토큰 이름대로).
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { startTestServer } from "./testServer.ts";

const dir = mkdtempSync(path.join(tmpdir(), "subtube-nochannel-"));
const VIDEO = "dQw4w9WgXcQ";
let server: Awaited<ReturnType<typeof startTestServer>>;

/** 계정 번호 → 가짜 Google 의 동작. created 파일이 생기면 "later" 계정에 채널이 생긴다. */
const MODES: Record<string, string> = {
  "1": "nochannel",
  "2": "later",
  "3": "other404",
  "4": "forbidden",
  "5": "quota",
  "6": "network",
  "7": "unauthorized",
  "8": "insert404",
  "9": "add404",
};
const created = path.join(dir, "created");

before(async () => {
  const accounts = Object.fromEntries(
    Object.entries(MODES).map(([sub, mode]) => [
      sub,
      {
        email: "someone@example.com",
        tokens: { accessToken: mode, refreshToken: mode, expiresAt: Date.now() + 3600_000 },
        channels: { fetchedAt: Date.now(), items: [] },
        extraChannels: [],
        selected: [],
        settings: { playMode: "embed" },
      },
    ]),
  );
  server = await startTestServer(
    dir,
    accounts,
    `import { existsSync } from "node:fs";
    const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    // https://developers.google.com/youtube/v3/docs/core_errors 의 오류 본문 모양
    const fail = (code, reason, message, domain = "youtube.playlist") =>
      json(code, { error: { errors: [{ domain, reason, message, locationType: "parameter", location: "channelId" }], code, message } });
    const noChannel = () => fail(404, "channelNotFound", "Channel not found.");
    globalThis.fetch = async (url, init) => {
      const u = new URL(String(url));
      if (u.pathname === "/token") return json(200, { access_token: new URLSearchParams(String(init.body)).get("refresh_token"), expires_in: 3600 });
      const mode = (init?.headers?.Authorization ?? "").slice(7);
      const method = init?.method ?? "GET";
      const what = method + " " + u.pathname.split("/").at(-1);
      console.log("[google] " + mode + " " + what);
      if (mode === "nochannel" || (mode === "later" && !existsSync(${JSON.stringify(created)}))) {
        if (what === "GET playlists") return noChannel();
        // 채널 없는 계정의 쓰기는 문서상 401 youtubeSignupRequired 로도 거절된다.
        return fail(401, "youtubeSignupRequired", "Unauthorized", "youtube.header");
      }
      if (what === "GET playlists") {
        if (mode === "other404") return fail(404, "playlistNotFound", "Playlist not found.");
        if (mode === "forbidden") return fail(403, "playlistForbidden", "Forbidden");
        if (mode === "quota") return fail(403, "quotaExceeded", "Quota exceeded.", "youtube.quota");
        if (mode === "unauthorized") return fail(401, "authError", "Invalid Credentials", "global");
        if (mode === "network") throw new TypeError("fetch failed");
        return json(200, { items: mode === "add404" ? [{ id: "PLmine", snippet: { title: "목록" } }] : [] });
      }
      if (what === "POST playlists") {
        if (mode === "insert404") return noChannel();
        return json(200, { id: "PLnew", snippet: { title: "새 목록" }, status: { privacyStatus: "private" } });
      }
      if (what === "POST playlistItems") return mode === "add404" ? noChannel() : json(200, { id: "item" });
      return json(200, { items: [] });
    };`,
  );
});

after(() => {
  server?.stop();
  rmSync(dir, { recursive: true, force: true });
});

const call = (sub: string, method: string, url: string, body?: unknown) => server.call(sub, method, url, body);
const list = (sub: string) => call(sub, "GET", `/api/playlists?video=${VIDEO}`);
const watchLater = (sub: string) => call(sub, "POST", "/api/watch-later", { videoId: VIDEO });
const create = (sub: string) => call(sub, "POST", "/api/playlists", { title: "새 목록", privacy: "private", videoId: VIDEO });
const calls = (sub: string) => [...server.log().matchAll(new RegExp(`\\[google\\] ${MODES[sub]} (.+)`, "g"))].map((m) => m[1]);

test("without a channel the list is empty and every save says a channel is needed", async () => {
  assert.deepEqual(await list("1").then((r) => [r.status, r.json]), [200, { items: [], watchLaterId: null }]);
  assert.deepEqual(calls("1"), ["GET playlists"]);
  for (const save of [watchLater, create]) {
    const r = await save("1");
    assert.deepEqual([r.status, r.error], [409, "no_channel"]);
  }
  assert.ok(!calls("1").some((c) => c.startsWith("POST")), "쓰기 호출(50 units)은 하지 않는다");
});

test("a channel created later works right away", async () => {
  assert.deepEqual((await list("2")).json.items, []);
  assert.equal((await create("2")).error, "no_channel");
  writeFileSync(created, "");
  assert.equal((await create("2")).status, 200);
  assert.equal((await watchLater("2")).status, 200);
});

test("channelNotFound from the write calls themselves also says a channel is needed, without retries", async () => {
  for (const save of [create, watchLater]) assert.equal((await save("8")).error, "no_channel");
  const r = await call("9", "POST", "/api/playlists/item", { playlistId: "PLmine", videoId: VIDEO });
  assert.deepEqual([r.status, r.error], [409, "no_channel"]);
  assert.equal(calls("9").filter((c) => c === "POST playlistItems").length, 1);
});

test("other failures keep their own errors", async () => {
  const expected: Record<string, [number, string]> = {
    "3": [500, "server_error"],
    "4": [500, "server_error"],
    "5": [503, "quota_exceeded"],
    "6": [500, "server_error"],
    "7": [401, "not_logged_in"],
  };
  for (const [sub, want] of Object.entries(expected)) {
    for (const act of [list, watchLater]) {
      const r = await act(sub);
      assert.deepEqual([r.status, r.error], want, `${MODES[sub]} ${act === list ? "list" : "watchLater"}`);
    }
  }
});
