// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { test } from "node:test";
import { Backfiller, type BackfillOptions, type FetchUploads } from "./backfill.ts";
import { SearchIndex, type IndexInput, type IndexKind } from "./searchIndex.ts";
import { queryTerms } from "./searchText.ts";

const t0 = Date.parse("2026-12-16T12:00:00Z");
const day = 86_400_000;

class NotFound extends Error {}
class Quota extends Error {}

/** 채널마다 종류별 영상 수를 정한 가짜 업로드 재생목록. 부른 횟수를 센다. */
function fakeUploads(sizes: Record<string, Partial<Record<IndexKind, number>>>, removed = new Set<string>()) {
  const calls: string[] = [];
  const fetch: FetchUploads = async (channelId, kind, pageToken) => {
    calls.push(`${channelId}/${kind}/${pageToken ?? 0}`);
    const n = sizes[channelId]?.[kind];
    if (!n) throw new NotFound();
    const all = Array.from({ length: n }, (_, i): IndexInput => ({
      id: `${channelId}-${kind}-${i}`,
      channelId,
      channelTitle: channelId,
      title: `${kind} 영상 ${i}`,
      publishedAt: new Date(t0 - i * day).toISOString(),
    })).filter((v) => !removed.has(v.id));
    const start = Number(pageToken ?? 0);
    const next = start + 50 < all.length ? String(start + 50) : undefined;
    return { videos: all.slice(start, start + 50), nextPageToken: next };
  };
  return { fetch, calls };
}

function setup(fetch: FetchUploads, over: Partial<BackfillOptions> = {}, used = { units: 0 }) {
  const ix = new SearchIndex(":memory:");
  const bf = new Backfiller(ix, fetch, {
    dailyUnits: 1000,
    stopAtTotal: 8000,
    channelCap: 1000,
    refreshMs: 25 * day,
    retryMs: 6 * 3600_000,
    totalUsedToday: () => used.units,
    day: (now) => new Date(now).toISOString().slice(0, 10),
    isNotFound: (e) => e instanceof NotFound,
    isQuota: (e) => e instanceof Quota,
    ...over,
  });
  return { ix, bf };
}

async function drain(bf: Backfiller, now: number, max = 1000) {
  const seen: string[] = [];
  for (let i = 0; i < max; i++) {
    const r = await bf.step(now);
    seen.push(r);
    if (r === "idle" || r === "budget" || r === "quota") break;
  }
  return seen;
}

const count = (ix: SearchIndex, ch: string, kind: IndexKind | "all" = "all") =>
  ix.search({ channelIds: [ch], terms: queryTerms("영상"), kind, limit: 10_000 }).total;

test("a channel's whole upload list is fetched once, 50 per unit, and empty kinds end on 404", async () => {
  const { fetch, calls } = fakeUploads({ UCa: { video: 120, short: 10 } });
  const { ix, bf } = setup(fetch);
  ix.want(["UCa"], t0);
  ix.want(["UCa"], t0); // 같은 채널을 여러 사용자가 써도 소스는 하나
  assert.deepEqual(ix.pendingChannels(["UCa"]), ["UCa"]);
  await drain(bf, t0);
  // video 3쪽 + short 1쪽 + live 404 1번
  assert.equal(calls.length, 5);
  assert.equal(bf.budget(t0).units, 5);
  assert.equal(count(ix, "UCa", "video"), 120);
  assert.equal(count(ix, "UCa", "short"), 10);
  assert.deepEqual(ix.pendingChannels(["UCa"]), []);
  assert.equal(await bf.step(t0 + 1000), "idle");
});

test("the daily budget stops the backfill and the next quota day resumes from the saved page", async () => {
  const { fetch, calls } = fakeUploads({ UCa: { video: 500 } });
  const { ix, bf } = setup(fetch, { dailyUnits: 4 });
  ix.want(["UCa"], t0);
  assert.deepEqual((await drain(bf, t0)).at(-1), "budget");
  assert.equal(calls.length, 4);
  assert.equal(count(ix, "UCa"), 200);
  // 다음 날: 처음부터가 아니라 200번째부터 이어 받는다.
  await drain(bf, t0 + day);
  assert.equal(calls[4], "UCa/video/200");
  assert.equal(count(ix, "UCa"), 400);
});

test("backfill pauses when the project-wide quota use reaches the stop line, and after a quota error until the next day", async () => {
  const used = { units: 7999 };
  const { fetch, calls } = fakeUploads({ UCa: { video: 100 } });
  const { ix, bf } = setup(fetch, { stopAtTotal: 8000 }, used);
  ix.want(["UCa"], t0);
  assert.equal(await bf.step(t0), "fetched");
  used.units = 8000;
  assert.equal(await bf.step(t0), "quota");
  assert.equal(calls.length, 1);

  const quota = setup(async () => {
    throw new Quota();
  });
  quota.ix.want(["UCa"], t0);
  assert.equal(await quota.bf.step(t0), "quota");
  assert.equal(await quota.bf.step(t0 + 1000), "quota");
  assert.equal(quota.bf.budget(t0 + day).units, 0);
});

test("a big channel stops at the per-channel cap with only the newest videos", async () => {
  const { fetch, calls } = fakeUploads({ UCnews: { video: 30_000 } });
  const { ix, bf } = setup(fetch, { channelCap: 200 });
  ix.want(["UCnews"], t0);
  await drain(bf, t0);
  assert.equal(calls.filter((c) => c.includes("/video/")).length, 4);
  assert.equal(count(ix, "UCnews"), 200);
  const oldest = ix.search({ channelIds: ["UCnews"], terms: ["영상199"], kind: "all", limit: 1 }).videos[0];
  assert.ok(oldest, "the 200 newest are kept");
  assert.deepEqual(ix.pendingChannels(["UCnews"]), []);
});

test("refresh re-reads after refreshMs and drops videos that were deleted or made private", async () => {
  const removed = new Set<string>();
  const { fetch } = fakeUploads({ UCa: { video: 60 } }, removed);
  const { ix, bf } = setup(fetch);
  ix.want(["UCa"], t0);
  await drain(bf, t0);
  assert.equal(count(ix, "UCa"), 60);
  removed.add("UCa-video-3");
  assert.equal(await bf.step(t0 + 10 * day), "idle", "not due yet");
  ix.want(["UCa"], t0 + 26 * day);
  await drain(bf, t0 + 26 * day);
  assert.equal(count(ix, "UCa"), 59);
  // 다시 받는 동안에도 처음 백필은 끝난 채널이라 '준비 중'으로 보이지 않는다.
  assert.deepEqual(ix.pendingChannels(["UCa"]), []);
});

test("a failing source is retried later instead of being called on every step", async () => {
  let fail = true;
  const ok = fakeUploads({ UCa: { video: 10 } });
  const { ix, bf } = setup(async (...a) => {
    if (fail) throw new Error("boom");
    return ok.fetch(...a);
  });
  ix.want(["UCa"], t0);
  const warn = console.warn;
  console.warn = () => {};
  try {
    assert.equal(await bf.step(t0), "error");
    // video 는 쉬는 중이라 다음 소스(live, short)로 넘어간다.
    assert.equal(await bf.step(t0), "error");
    assert.equal(await bf.step(t0), "error");
    assert.equal(await bf.step(t0), "idle");
  } finally {
    console.warn = warn;
  }
  fail = false;
  await drain(bf, t0 + 7 * 3600_000);
  assert.equal(count(ix, "UCa"), 10);
});

test("videos purged at 30 days reopen the channel: the 'preparing' notice comes back and the backfill fills it again", async () => {
  const used = { units: 0 };
  const { fetch } = fakeUploads({ UCa: { video: 100 } });
  const { ix, bf } = setup(fetch, {}, used);
  ix.want(["UCa"], t0);
  await drain(bf, t0);
  assert.equal(count(ix, "UCa"), 100);
  assert.deepEqual(ix.pendingChannels(["UCa"]), []);
  // 25일이 지나 다시 받을 때가 됐지만 그날부터 프로젝트가 80%를 넘어 백필이 쉰다.
  used.units = 8000;
  assert.equal(await bf.step(t0 + 26 * day), "quota");
  ix.want(["UCa"], t0 + 26 * day);
  // 30일 정리: 영상이 빠지면 '준비 중'이 다시 뜬다(예전에는 100개 → 0개가 되고도 안내가 없었다).
  const p = ix.purge(t0 + 31 * day, 30 * day, 30 * day);
  assert.equal(p.reopened, 1);
  assert.equal(count(ix, "UCa"), 0);
  assert.deepEqual(ix.pendingChannels(["UCa"]), ["UCa"]);
  // 할당량이 돌아오면 다시 채운다.
  used.units = 0;
  await drain(bf, t0 + 32 * day);
  assert.equal(count(ix, "UCa"), 100);
  assert.deepEqual(ix.pendingChannels(["UCa"]), []);
});

test("a refresh close to the 30-day purge goes before new channels, and older refreshes go first", async () => {
  const { fetch, calls } = fakeUploads({ UCold: { video: 10 }, UCmid: { video: 10 }, UCnew: { video: 10 } });
  const { ix, bf } = setup(fetch);
  ix.want(["UCold"], t0);
  await drain(bf, t0);
  ix.want(["UCmid"], t0 + 2 * day);
  await drain(bf, t0 + 2 * day);
  const now = t0 + 28 * day;
  ix.want(["UCnew", "UCmid", "UCold"], now);
  calls.length = 0;
  await drain(bf, now);
  // UCold(28일, 정리 임박) → UCnew(새 채널) → UCmid(26일)
  assert.deepEqual(
    calls.filter((c) => c.endsWith("/video/0")).map((c) => c.split("/")[0]),
    ["UCold", "UCnew", "UCmid"],
  );
});
