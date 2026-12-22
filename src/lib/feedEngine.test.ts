// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { test } from "node:test";
import { FeedEngine, MAX_AGE_MS, type FeedLimits } from "./feedEngine.ts";
import type { Video } from "./types.ts";

const T = Date.parse("2026-12-20T00:00:00Z");
const HOUR = 3600_000;
const DAY = 24 * HOUR;

function channel(id: string, n: number, offset = 0): Video[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `${id}-${String(i).padStart(5, "0")}`,
    channelId: id,
    channelTitle: id,
    title: `${id} ${i}`,
    // 채널마다 시각을 조금씩 엇갈리게 해 합칠 때 순서가 섞이게 한다.
    publishedAt: new Date(T - i * HOUR - offset * 60_000).toISOString(),
    thumbnail: "",
    isShort: false,
  }));
}

function setup(sizes: Record<string, number>, limits: FeedLimits, clock = { now: T }) {
  const all = new Map(Object.entries(sizes).map(([id, n], k) => [id, channel(id, n, k)]));
  const calls: string[] = [];
  const engine = new FeedEngine(
    {
      fetchRss: async (id) => all.get(id)!.slice(0, 15),
      fetchUploads: async (_key, id, _p, token) => {
        calls.push(`${id}@${token ?? 0}`);
        const start = Number(token ?? 0);
        const list = all.get(id)!;
        return { videos: list.slice(start, start + 50), nextPageToken: start + 50 < list.length ? String(start + 50) : undefined };
      },
      fetchDetails: async () => new Map(),
      isQuota: () => false,
      now: () => clock.now,
    },
    limits,
  );
  const expected = [...all.values()].flat().sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || b.id.localeCompare(a.id));
  return { engine, calls, expected, all, clock };
}

/** 피드를 끝까지(또는 max 개까지) 내려 받은 영상 ID 를 돌려준다. */
async function scroll(engine: FeedEngine, ids: string[], max = Infinity, cursor: string | null = null) {
  const out: string[] = [];
  for (let i = 0; i < 1000 && out.length < max; i++) {
    const page = await engine.getPage("u", ids, { kind: "video", force: false, cursor, limit: 30 });
    out.push(...page.videos.map((v) => v.id));
    cursor = page.nextCursor;
    if (!page.hasMore) break;
  }
  return { ids: out, cursor };
}

const big: FeedLimits = { perSource: 100_000, total: 100_000, maxPages: 2_000 };
const small: FeedLimits = { perSource: 200, total: 300, maxPages: 2_000 };

test("scrolling past the per-source and total caps keeps the order, skips nothing and repeats nothing", async () => {
  const { engine, calls, expected } = setup({ A: 1200, B: 700 }, small);
  const { ids } = await scroll(engine, ["A", "B"]);
  assert.equal(ids.length, expected.length);
  assert.deepEqual(ids, expected.map((v) => v.id));
  assert.equal(new Set(ids).size, ids.length);
  // 한 사람이 차례로 내려가면 페이지마다 한 번씩만 읽는다(A 24쪽 + B 14쪽).
  assert.equal(calls.length, 24 + 14);
  assert.ok(engine.stats().videos <= small.total);
});

test("a second reader from the top re-reads only the pages that were let go, once each", async () => {
  const { engine, calls } = setup({ A: 1000 }, small);
  await scroll(engine, ["A"]);
  const first = calls.length;
  assert.equal(first, 20);
  const again = await scroll(engine, ["A"]);
  assert.equal(again.ids.length, 1000);
  // 앞쪽 2쪽은 마지막까지 들고 있으므로 다시 읽지 않는다. 나머지는 페이지마다 한 번씩만 다시 읽는다.
  const reread = calls.slice(first);
  assert.ok(reread.length <= 20 - 2, `re-read ${reread.length}`);
  assert.ok(!reread.includes("A@0") && !reread.includes("A@50"));
  assert.equal(new Set(reread).size, reread.length);
});

test("two readers taking turns at different depths do not make the same page be read over and over", async () => {
  const { engine, calls } = setup({ A: 2000 }, { perSource: 300, total: 300, maxPages: 2_000 });
  let c1: string | null = null;
  let c2: string | null = null;
  const seen1: string[] = [];
  const seen2: string[] = [];
  for (let i = 0; i < 40; i++) {
    const p1 = await engine.getPage("u1", ["A"], { kind: "video", force: false, cursor: c1, limit: 30 });
    seen1.push(...p1.videos.map((v) => v.id));
    c1 = p1.nextCursor;
    if (i % 2 === 0) {
      const p2 = await engine.getPage("u2", ["A"], { kind: "video", force: false, cursor: c2, limit: 30 });
      seen2.push(...p2.videos.map((v) => v.id));
      c2 = p2.nextCursor;
    }
  }
  assert.equal(new Set(seen1).size, seen1.length);
  assert.equal(new Set(seen2).size, seen2.length);
  // 1,200 + 600개를 보는 데 처음 읽기 24쪽. 다시 읽기는 뒤따르는 사람이 내려놓인 페이지를 만날 때뿐이라 그보다 적다.
  assert.ok(calls.length <= 24 + 12, `calls ${calls.length}`);
});

test("pages keep their own fetch time: reading a new page does not make old pages look new, and 30-day-old pages are dropped from memory and disk", async () => {
  const clock = { now: T };
  const { engine, calls } = setup({ A: 400 }, big, clock);
  const first = await scroll(engine, ["A"], 90); // RSS + 2쪽
  assert.equal(calls.length, 2);
  clock.now = T + 20 * DAY;
  await scroll(engine, ["A"], 300, first.cursor); // 20일 뒤 더 내려감
  const saved = [...engine.savedSources()];
  assert.equal(saved.length, 1);
  // 저장 항목의 시각은 가장 먼저 받은 페이지 기준이다(예전에는 마지막으로 읽은 시각이었다).
  assert.equal(saved[0][1].at, T);
  assert.deepEqual([...new Set(saved[0][1].v.pages.map((p) => p.at))], [T, T + 20 * DAY]);

  clock.now = T + 31 * DAY;
  const before = calls.length;
  const again = await scroll(engine, ["A"], 60);
  assert.equal(again.ids.length, 60);
  // 첫 페이지가 30일을 넘어 그 뒤를 모두 버렸고, 다시 읽었다.
  assert.ok(calls.length > before);
  for (const [, e] of engine.savedSources()) for (const p of e.v.pages) assert.ok(clock.now - p.at < MAX_AGE_MS);
});

test("saved sources come back after a restart, and entries in the old format (no per-page time) are dropped", async () => {
  const { engine, calls } = setup({ A: 300 }, big);
  await scroll(engine, ["A"]);
  const saved = [...engine.savedSources()];
  const old: [string, { at: number; v: never }][] = [["B:UULF", { at: T, v: { videos: [], exhausted: false } as never }]];
  const next = setup({ A: 300 }, big);
  const r = next.engine.restoreSources([...saved, ...old] as never);
  assert.deepEqual(r, { kept: 1, dropped: 1 });
  const { ids } = await scroll(next.engine, ["A"]);
  assert.equal(ids.length, 300);
  assert.equal(next.calls.length, 0, "restored pages are not read again");
  assert.equal(calls.length, 6);
});

test("a source nobody opens again is still dropped from memory 30 days after its pages were fetched", async () => {
  const clock = { now: T };
  const { engine } = setup({ A: 300, B: 20 }, big, clock);
  await scroll(engine, ["A"]);
  assert.equal(engine.stats().videos, 300);
  clock.now = T + 31 * DAY;
  await scroll(engine, ["B"]); // 다른 채널 요청 때 한 시간마다 도는 정리
  // A 의 300개는 버리고 B 를 새로 읽은 20개만 남는다.
  assert.equal(engine.stats().videos, 20);
  assert.deepEqual([...engine.savedSources()].map(([k]) => k), ["B:UULF"]);
});
