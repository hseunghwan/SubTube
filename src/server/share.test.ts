// 공유한 영상의 채널 추가(/api/channels/share). 실제 서버를 띄우고 YouTube 만 가짜로 답한다.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { startTestServer } from "./testServer.ts";

const dir = mkdtempSync(path.join(tmpdir(), "subtube-share-"));
const ch = (c: string) => `UC${c.repeat(22)}`;
const [SUBSCRIBED, OTHER, GONE] = [ch("s"), ch("o"), ch("g")];
const V = { subscribed: "vSubscribed", other: "vOtherVideo", private: "vPrivateVid", missing: "vMissingVid", gone: "vGoneChanne", quota: "vQuotaVideo" };
let server: Awaited<ReturnType<typeof startTestServer>>;

const account = (extra: object = {}) => ({
  email: "someone@example.com",
  tokens: { accessToken: "t", refreshToken: "t", expiresAt: Date.now() + 3600_000 },
  channels: { fetchedAt: Date.now(), items: [{ id: SUBSCRIBED, title: "구독 채널", thumbnail: "https://example.com/s.jpg" }] },
  extraChannels: [],
  selected: [],
  settings: { playMode: "embed" },
  ...extra,
});

before(async () => {
  const many = Array.from({ length: 500 }, (_, i) => ({ id: `UC${String(i).padStart(22, "0")}`, title: `${i}`, thumbnail: "" }));
  server = await startTestServer(
    dir,
    { "1": account(), "2": account(), "3": account({ extraChannels: many }), "4": account(), "5": account() },
    `const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    const owners = ${JSON.stringify({ [V.subscribed]: SUBSCRIBED, [V.other]: OTHER, [V.private]: OTHER, [V.gone]: GONE })};
    globalThis.fetch = async (url) => {
      const u = new URL(String(url));
      if (u.pathname === "/token") return json(200, { access_token: "t", expires_in: 3600 });
      const id = u.searchParams.get("id");
      console.log("[youtube] " + u.pathname.split("/").at(-1) + " " + id);
      if (id === ${JSON.stringify(V.quota)}) return json(403, { error: { errors: [{ domain: "youtube.quota", reason: "quotaExceeded" }], code: 403, message: "Quota exceeded." } });
      if (u.pathname.endsWith("/videos")) {
        if (!owners[id]) return json(200, { items: [] });
        return json(200, { items: [{ snippet: { channelId: owners[id], channelTitle: "영상 채널" }, status: { privacyStatus: id === ${JSON.stringify(V.private)} ? "private" : "public" } }] });
      }
      if (id === ${JSON.stringify(GONE)}) return json(200, {});
      return json(200, { items: [{ id, snippet: { title: "직접 추가한 채널", thumbnails: { medium: { url: "https://example.com/o.jpg" } } } }] });
    };`,
  );
});

after(() => {
  server?.stop();
  rmSync(dir, { recursive: true, force: true });
});

const share = (sub: string | null, video: unknown, headers?: Record<string, string>) => server.call(sub, "POST", "/api/channels/share", { video }, headers);
const calls = () => [...server.log().matchAll(/\[youtube\] (\w+) /g)].map((m) => m[1]);
const saved = (sub: string) => {
  const { selected, extraChannels } = server.account(sub);
  return { selected, extra: extraChannels.map((c: { id: string }) => c.id) };
};
async function used(fn: () => Promise<unknown>) {
  const before = calls().length;
  await fn();
  return calls().slice(before);
}

test("구독한 채널은 선택에만 넣는다(1 unit)", async () => {
  const cost = await used(async () => {
    const r = await share("1", V.subscribed);
    assert.deepEqual([r.status, r.json.channel.title, r.json.already], [200, "구독 채널", false]);
  });
  assert.deepEqual(cost, ["videos"]);
  assert.deepEqual(saved("1"), { selected: [SUBSCRIBED], extra: [] });
});

test("구독하지 않은 채널은 직접 추가한 채널로 넣는다(2 units)", async () => {
  const cost = await used(async () => {
    const r = await share("1", V.other);
    assert.deepEqual([r.status, r.json.channel.title, r.json.channel.extra], [200, "직접 추가한 채널", true]);
  });
  assert.deepEqual(cost, ["videos", "channels"]);
  assert.deepEqual(saved("1"), { selected: [SUBSCRIBED, OTHER], extra: [OTHER] });
  const list = await server.call("1", "GET", "/api/channels");
  assert.deepEqual(list.json.channels.map((c: { id: string }) => c.id), [SUBSCRIBED, OTHER]);
});

test("이미 고른 채널이면 그대로 두고 알려 준다", async () => {
  const before = saved("1");
  const r = await share("1", V.other);
  assert.deepEqual([r.status, r.json.already, r.json.channel.title], [200, true, "직접 추가한 채널"]);
  assert.deepEqual(saved("1"), before);
});

test("같은 공유가 동시에 두 번 와도 한 번만 들어간다", async () => {
  const rs = await Promise.all([share("2", V.other), share("2", V.other)]);
  assert.deepEqual(rs.map((r) => r.json.already).sort(), [false, true]);
  assert.deepEqual(saved("2"), { selected: [OTHER], extra: [OTHER] });
});

test("선택을 풀어 둔 직접 추가 채널은 다시 고르기만 한다(1 unit)", async () => {
  await server.call("2", "PUT", "/api/selection", { selected: [] });
  assert.deepEqual(await used(() => share("2", V.other)), ["videos"]);
  assert.deepEqual(saved("2"), { selected: [OTHER], extra: [OTHER] });
});

test("비공개·없는 영상, 없어진 채널, 상한, 할당량 초과는 목록을 바꾸지 않는다", async () => {
  for (const [sub, video, status, error] of [
    ["4", V.private, 404, "video_not_found"],
    ["4", V.missing, 404, "video_not_found"],
    ["4", V.gone, 404, "channel_unavailable"],
    ["4", V.quota, 503, "quota_exceeded"],
    ["3", V.other, 400, "too_many"],
  ] as const) {
    const before = saved(sub);
    const r = await share(sub, video);
    assert.deepEqual([r.status, r.error], [status, error], video);
    assert.deepEqual(saved(sub), before, video);
  }
});

test("로그인하지 않았거나, 다른 출처거나, GET 이거나, ID 가 아니면 YouTube 도 부르지 않는다", async () => {
  const cost = await used(async () => {
    assert.equal((await share(null, V.other)).status, 401);
    assert.equal((await share("5", V.other, { origin: "https://evil.example" })).status, 403);
    assert.equal((await server.call("5", "GET", `/api/channels/share?video=${V.other}`)).status, 405);
    for (const bad of [undefined, 1, "", "https://youtu.be/vOtherVideo", "short"]) assert.equal((await share("5", bad)).status, 400);
  });
  assert.deepEqual(cost, []);
  assert.deepEqual(saved("5"), { selected: [], extra: [] });
});
