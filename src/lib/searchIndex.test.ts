// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { test } from "node:test";
import { SearchIndex, type IndexInput, type IndexKind } from "./searchIndex.ts";
import { queryTerms } from "./searchText.ts";

const now = Date.parse("2026-12-16T00:00:00Z");
const day = 86_400_000;

function video(id: string, title: string, daysAgo: number, extra: Partial<IndexInput> = {}): IndexInput {
  return {
    id,
    channelId: "UCa",
    channelTitle: "AI 리서치 요약",
    title,
    publishedAt: new Date(now - daysAgo * day).toISOString(),
    description: "",
    ...extra,
  };
}

function seed(rows: [IndexInput, IndexKind][]) {
  const ix = new SearchIndex(":memory:");
  ix.upsert(
    rows.map(([v, kind]) => ({ v, kind })),
    now,
    "playlist",
  );
  return ix;
}

const find = (ix: SearchIndex, q: string, more: { kind?: IndexKind | "all"; channelIds?: string[]; limit?: number; cursor?: string | null } = {}) =>
  ix.search({ channelIds: more.channelIds ?? ["UCa", "UCb"], terms: queryTerms(q), kind: more.kind ?? "all", limit: more.limit ?? 30, cursor: more.cursor });

test("matches ignore spaces, case, NFC form and word order, over title, channel name and description", () => {
  const ix = seed([
    [video("v1", "한 번에 이해하는 핵심 개념", 1), "video"],
    [video("v2", "Weekly digest", 2, { description: "이번 주 부록: 트랜스포머 정리" }), "video"],
    [video("v3", "경제 브리핑", 3, { channelId: "UCb", channelTitle: "오늘의 경제" }), "video"],
  ]);
  assert.deepEqual(find(ix, "핵심개념").videos.map((v) => v.id), ["v1"]);
  assert.deepEqual(find(ix, "핵심 개념".normalize("NFD")).videos.map((v) => v.id), ["v1"]);
  // "리서치"·"AI" 는 채널명에 있다(어순이 달라도 맞는다).
  assert.deepEqual(find(ix, "리서치 ai").videos.map((v) => v.id), ["v1", "v2"]);
  assert.deepEqual(find(ix, "트랜스포머").videos.map((v) => v.id), ["v2"]);
  assert.deepEqual(find(ix, "WEEKLY 부록").videos.map((v) => v.id), ["v2"]);
  assert.deepEqual(find(ix, "핵심 경제").videos, []);
});

test("only the user's channels are searched, and the chip and channel filters are ANDed", () => {
  const ix = seed([
    [video("a1", "개념 영상", 1), "video"],
    [video("a2", "개념 쇼츠", 2), "short"],
    [video("a3", "개념 라이브", 3), "live"],
    [video("b1", "개념 다른 채널", 1, { channelId: "UCb" }), "video"],
  ]);
  assert.deepEqual(find(ix, "개념", { channelIds: ["UCa"] }).videos.map((v) => v.id), ["a1", "a2", "a3"]);
  assert.deepEqual(find(ix, "개념", { kind: "short" }).videos.map((v) => v.id), ["a2"]);
  assert.deepEqual(find(ix, "개념", { kind: "video", channelIds: ["UCb"] }).videos.map((v) => v.id), ["b1"]);
  assert.deepEqual(find(ix, "개념", { channelIds: [] }).videos, []);
});

test("title or channel matches come before description-only matches, newest first within each group, and pages continue by cursor", () => {
  const ix = seed([
    [video("d-new", "주간 소식", 1, { description: "핵심 개념 정리" }), "video"],
    [video("t-old", "핵심 개념 1편", 400), "video"],
    [video("t-new", "핵심 개념 2편", 10), "video"],
    [video("d-old", "옛날 방송", 900, { description: "핵심개념" }), "video"],
    // 낱말 하나는 제목에, 하나는 설명에만 있으면 설명 묶음이다.
    [video("mixed", "핵심 요약", 5, { description: "개념" }), "video"],
  ]);
  const all = find(ix, "핵심 개념");
  assert.deepEqual(all.videos.map((v) => v.id), ["t-new", "t-old", "d-new", "mixed", "d-old"]);
  assert.equal(all.total, 5);
  assert.equal(all.nextCursor, null);

  const ids: string[] = [];
  let cursor: string | null = null;
  do {
    const page = find(ix, "핵심 개념", { limit: 2, cursor });
    ids.push(...page.videos.map((v) => v.id));
    cursor = page.nextCursor;
  } while (cursor);
  assert.deepEqual(ids, ["t-new", "t-old", "d-new", "mixed", "d-old"]);
});

test("RSS upserts keep a known live video as live", () => {
  const ix = seed([[video("l1", "지난 라이브", 1), "live"]]);
  ix.upsert([{ v: video("l1", "지난 라이브 (다시보기)", 1), kind: "video" }], now + 1, "rss");
  assert.deepEqual(find(ix, "다시보기", { kind: "live" }).videos.map((v) => v.id), ["l1"]);
});

test("purge drops videos fetched over 30 days ago and channels nobody has used for 30 days", () => {
  const ix = new SearchIndex(":memory:");
  ix.want(["UCa", "UCb"], now - 40 * day);
  ix.want(["UCa"], now);
  ix.upsert([{ v: video("old", "개념", 1), kind: "video" }], now - 31 * day, "playlist");
  ix.upsert([{ v: video("new", "개념", 1), kind: "video" }], now, "playlist");
  ix.upsert([{ v: video("b", "개념", 1, { channelId: "UCb" }), kind: "video" }], now, "playlist");
  assert.deepEqual(ix.purge(now, 30 * day, 30 * day), { videos: 1, channels: 1, reopened: 1 });
  assert.deepEqual(find(ix, "개념").videos.map((v) => v.id), ["new"]);
  assert.equal(ix.stats().channels, 1);
});

test("channelOf 는 색인에 있는 영상의 채널을 준다", () => {
  const ix = new SearchIndex(":memory:");
  const v = { id: "aaaaaaaaaaa", channelId: "UCx", channelTitle: "채널", title: "t", publishedAt: "2026-01-01T00:00:00Z" };
  ix.upsert([{ v, kind: "video" }], 1, "rss");
  assert.deepEqual(ix.channelOf("aaaaaaaaaaa"), { id: "UCx", title: "채널" });
  assert.equal(ix.channelOf("bbbbbbbbbbb"), null);
});
