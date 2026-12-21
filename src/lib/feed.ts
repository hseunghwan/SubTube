import path from "path";
import { config } from "./config";
import { setBounded } from "./bounded";
import { detailTtlMs } from "./cachePolicy";
import { persistEntries, readEntries, type Entry } from "./diskCache";
import { fetchUploadsPage, fetchVideoDetails, QuotaError, type UploadsPrefix, type VideoDetails } from "./google";
import { fetchChannelFeed, mapLimit } from "./rss";
import type { StoreKey } from "./store";
import type { FeedKind, Video } from "./types";

/*
 * 무한 스크롤 피드.
 *
 * 채널마다 RSS(최근 15개, 쿼터 없음)를 먼저 읽고, 그보다 오래된 영상이 필요해지면 YouTube 가 채널마다 자동으로
 * 만드는 업로드 플레이리스트(playlistItems.list, 50개당 1 unit)를 이어서 읽는다.
 *   UULF: 일반 영상(Shorts·라이브 제외) / UUSH: Shorts / UULV: 라이브
 * 칩(전체·동영상·Shorts·라이브)에 필요한 플레이리스트만 읽으므로 Shorts 여부를 따로 확인할 필요가 없다.
 *
 * 각 (채널, 플레이리스트)를 "소스"라 부른다. RSS 는 모든 종류를 최신순으로 15개 주므로, RSS 의 가장 오래된
 * 영상보다 새 것은 어느 소스든 RSS 안에 다 있다. 그래서 모든 소스를 RSS 로 채워 시작한다.
 *
 * 여러 소스를 시간순으로 합칠 때, 아직 더 읽을 게 남은 소스들 가운데 "가장 최근까지만 읽은" 소스의 마지막
 * 시각(frontier)보다 새 영상만 순서가 확정된다. 페이지를 채울 만큼 확정된 영상이 없으면 frontier 를 정하는
 * 소스부터 더 읽는다.
 */

export const PAGE_SIZE = 30;
const RSS_MAX = 15; // YouTube RSS 는 채널당 최근 15개만 준다
const MAX_UPLOAD_CALLS_PER_REQUEST = 24; // 한 페이지 요청에서 쓰는 playlistItems 호출 상한
const EXTEND_PARALLEL = 8;

type Prefix = Exclude<UploadsPrefix, "UU">;

type SourceState = {
  videos: Map<string, Video>;
  /** 플레이리스트를 한 번이라도 읽었는지. 읽은 뒤에는 RSS 개수로 끝을 판단하지 않는다. */
  started: boolean;
  pageToken?: string;
  exhausted: boolean;
  oldest: string; // 지금까지 읽은 가장 오래된 publishedAt(ISO). 영상이 없으면 ""
  /** videos 를 최신순으로 정렬해 둔 것. videos 가 바뀌면 지운다(sortedOf 가 다시 만든다). */
  sorted?: Video[];
  /** 마지막으로 합친 RSS 배열. RSS 캐시가 그대로면(같은 배열) 다시 합치지 않는다. */
  rss?: Video[];
};

const sources = new Map<string, SourceState>();
const sourceKey = (id: string, p: Prefix) => `${id}:${p}`;
const ALL_PREFIXES: Prefix[] = ["UULF", "UUSH", "UULV"];
/**
 * 공유 캐시 상한(1 GB 서버, 힙 384 MB). 소스는 채널마다 최대 3개(동영상·Shorts·라이브)이고, 이전 영상을 읽을수록 커진다
 * (50개씩). 영상 정보는 항목당 100바이트 안팎.
 */
const MAX_SOURCES = 3_000;
const MAX_VIDEOS = 200_000;
const detailCache = new Map<string, { at: number; d: VideoDetails }>();
/** Shorts 여부: RSS 링크(/shorts/) 또는 UUSH 에서 읽었는지로 정한다. */
const shortCache = new Map<string, boolean>();

/*
 * 재시작해도 할당량을 다시 쓰지 않도록 영상 정보와 '이전 영상'(playlistItems 로 읽은 업로드 목록)을 디스크에 둔다.
 * RSS 로만 채운 소스는 무료라 저장하지 않는다.
 */
const CACHE_DIR = path.join(config.dataDir, "cache");
type SavedSource = { videos: Video[]; pageToken?: string; exhausted: boolean };

for (const [id, e] of readEntries<VideoDetails>(CACHE_DIR, "details")) detailCache.set(id, { at: e.at, d: e.v });
const savedAt = new Map<string, number>();
for (const [k, e] of readEntries<SavedSource>(CACHE_DIR, "sources")) {
  const videos = new Map<string, Video>();
  for (const v of e.v.videos) {
    videos.set(v.id, v);
    if (!shortCache.has(v.id)) shortCache.set(v.id, v.isShort);
  }
  const st: SourceState = { videos, started: true, pageToken: e.v.pageToken, exhausted: e.v.exhausted, oldest: "" };
  recomputeOldest(st);
  sources.set(k, st);
  savedAt.set(k, e.at);
}

const detailsChanged = persistEntries<VideoDetails>(CACHE_DIR, "details", 200_000, function* () {
  for (const [id, c] of detailCache) yield [id, { at: c.at, v: c.d }];
});
const sourcesChanged = persistEntries<SavedSource>(CACHE_DIR, "sources", 2_000, function* () {
  for (const [k, st] of sources) {
    if (!st.started) continue;
    const videos = [...st.videos.values()].map((v) => ({ ...v, isShort: shortCache.get(v.id) ?? v.isShort }));
    yield [k, { at: savedAt.get(k) ?? Date.now(), v: { videos, pageToken: st.pageToken, exhausted: st.exhausted } } satisfies Entry<SavedSource>];
  }
});

/** 채널별 오류. message 는 운영 기록용이고 화면에는 채널 이름만 보인다. quota 는 YouTube 일일 할당량 초과. */
export type FeedError = { channelId: string; message: string; quota?: boolean };
export type FeedPage = { videos: Video[]; nextCursor: string | null; hasMore: boolean; errors: FeedError[] };
export type FeedQuery = {
  cursor?: string | null;
  limit?: number;
  kind: FeedKind;
  force: boolean;
};

function prefixesFor(kind: FeedKind): Prefix[] {
  if (kind === "video") return ["UULF"];
  if (kind === "short") return ["UUSH"];
  if (kind === "live") return ["UULV"];
  return ALL_PREFIXES;
}

function matches(v: Video, kind: FeedKind): boolean {
  if (kind === "short") return v.isShort;
  if (kind === "video") return !v.isShort && !v.isLiveContent;
  if (kind === "live") return !!v.isLiveContent;
  return true;
}

const iso = (s: string) => {
  const t = Date.parse(s);
  return Number.isNaN(t) ? s : new Date(t).toISOString();
};

export const cursorOf = (v: Video) => `${v.publishedAt}|${v.id}`;

/** 최신순 정렬에서 v 가 cursor 보다 뒤(더 오래됨)인가 */
function olderThan(v: Video, cursor: string): boolean {
  const i = cursor.lastIndexOf("|");
  const at = i < 0 ? cursor : cursor.slice(0, i);
  const id = i < 0 ? "" : cursor.slice(i + 1);
  return v.publishedAt < at || (v.publishedAt === at && v.id < id);
}

const byNewest = (a: Video, b: Video) => b.publishedAt.localeCompare(a.publishedAt) || b.id.localeCompare(a.id);

function recomputeOldest(st: SourceState) {
  let oldest = "";
  for (const v of st.videos.values()) if (!oldest || v.publishedAt < oldest) oldest = v.publishedAt;
  st.oldest = oldest;
}

/** RSS 배열마다 Shorts 여부를 한 번만 기록한다(같은 캐시 배열이 요청마다 다시 온다). */
const shortsRecorded = new WeakSet<Video[]>();

async function syncRss(id: string, prefixes: Prefix[], force: boolean): Promise<void> {
  // 새로고침은 RSS 만 다시 읽는다. 이미 playlistItems 로 읽어 둔 이전 영상은 바뀌지 않으므로 그대로 둔다.
  const rss = await fetchChannelFeed(id, force);
  if (!shortsRecorded.has(rss)) {
    shortsRecorded.add(rss);
    for (const v of rss) setBounded(shortCache, v.id, v.isShort, MAX_VIDEOS);
  }
  for (const p of prefixes) {
    let st = sources.get(sourceKey(id, p));
    if (st?.rss === rss) continue;
    // 그사이 RSS 15개보다 많이 올라와서 RSS 와 읽어 둔 목록이 겹치지 않으면 사이가 비므로 처음부터 다시 읽는다.
    if (st?.started && rss.length && !rss.some((v) => st!.videos.has(v.id))) {
      sources.delete(sourceKey(id, p));
      st = undefined;
    }
    if (!st) {
      st = { videos: new Map(), started: false, exhausted: false, oldest: "" };
      setBounded(sources, sourceKey(id, p), st, MAX_SOURCES);
    }
    // RSS 쪽 정보(Shorts 여부, 조회수)가 더 정확하므로 덮어쓴다. 종류가 안 맞는 영상은 페이지를 만들 때 거른다.
    for (const v of rss) st.videos.set(v.id, { ...v, publishedAt: iso(v.publishedAt) });
    st.rss = rss;
    st.sorted = undefined;
    if (!st.started) st.exhausted = rss.length < RSS_MAX;
    recomputeOldest(st);
  }
}

const sortedOf = (st: SourceState) => (st.sorted ??= [...st.videos.values()].sort(byNewest));

/** 최신순 배열에서 cursor 보다 오래된 첫 위치. */
function afterCursor(arr: Video[], cursor: string | null): number {
  if (!cursor) return 0;
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (olderThan(arr[mid], cursor)) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/**
 * 소스마다 최신순으로 정렬된 목록을 하나로 합쳐 최신순으로 하나씩 낸다(cursor 이후, frontier 이전까지). 같은 영상은 처음 나온 것만.
 * 페이지를 채울 만큼만 꺼내므로 모든 후보를 복사해 정렬하지 않는다. 시각이 같으면 live 의 앞쪽 소스가 먼저다.
 */
function* newestFirst(live: { st: SourceState }[], cursor: string | null, frontier: string): Generator<Video> {
  type Head = { arr: Video[]; i: number; order: number };
  const before = (a: Head, b: Head) => byNewest(a.arr[a.i], b.arr[b.i]) < 0 || (byNewest(a.arr[a.i], b.arr[b.i]) === 0 && a.order < b.order);
  const heap: Head[] = [];
  const push = (h: Head) => {
    heap.push(h);
    for (let i = heap.length - 1; i > 0; ) {
      const parent = (i - 1) >> 1;
      if (!before(heap[i], heap[parent])) break;
      [heap[i], heap[parent]] = [heap[parent], heap[i]];
      i = parent;
    }
  };
  const pop = (): Head => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && before(heap[l], heap[m])) m = l;
        if (r < heap.length && before(heap[r], heap[m])) m = r;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    return top;
  };
  live.forEach(({ st }, order) => {
    const arr = sortedOf(st);
    const i = afterCursor(arr, cursor);
    if (i < arr.length) push({ arr, i, order });
  });
  const seen = new Set<string>();
  while (heap.length) {
    const h = pop();
    const v = h.arr[h.i];
    if (frontier && v.publishedAt < frontier) continue;
    if (++h.i < h.arr.length) push(h);
    if (seen.has(v.id)) continue;
    seen.add(v.id);
    yield { ...v };
  }
}

const extending = new Map<string, Promise<void>>();

/** 같은 소스를 동시에 두 번 읽지 않도록 진행 중인 요청을 공유한다. */
function extend(key: StoreKey, id: string, p: Prefix, errors: FeedError[]): Promise<void> {
  const k = sourceKey(id, p);
  const running = extending.get(k);
  if (running) return running;
  const promise = extendOnce(key, id, p, errors).finally(() => extending.delete(k));
  extending.set(k, promise);
  return promise;
}

async function extendOnce(key: StoreKey, id: string, p: Prefix, errors: FeedError[]): Promise<void> {
  const st = sources.get(sourceKey(id, p));
  if (!st || st.exhausted) return;
  try {
    const page = await fetchUploadsPage(key, id, p, st.pageToken);
    for (const v of page.videos) {
      if (!shortCache.has(v.id)) setBounded(shortCache, v.id, p === "UUSH", MAX_VIDEOS);
      if (!st.videos.has(v.id)) st.videos.set(v.id, { ...v, publishedAt: iso(v.publishedAt) });
    }
    st.started = true;
    st.pageToken = page.nextPageToken;
    st.exhausted = !page.nextPageToken;
    st.sorted = undefined;
    recomputeOldest(st);
    savedAt.set(sourceKey(id, p), Date.now());
    sourcesChanged();
  } catch (e) {
    // 해당 종류 영상이 하나도 없는 채널의 플레이리스트는 404. 읽을 수 없으면 RSS 범위까지만 보여 준다.
    st.exhausted = true;
    if (!/ 404:/.test((e as Error).message)) {
      errors.push({ channelId: id, message: `이전 영상 조회 실패: ${(e as Error).message}`, quota: e instanceof QuotaError });
    }
  }
}

/** 요청 하나가 쓴 YouTube API 호출 수(쿼터 단위와 같다). 로그용. */
type Usage = { uploads: number; details: number };

async function ensureDetails(key: StoreKey, videos: Video[], errors: FeedError[], usage: Usage): Promise<void> {
  const now = Date.now();
  const missing = videos.filter((v) => {
    const c = detailCache.get(v.id);
    return !c || now - c.at > detailTtlMs(v.publishedAt, c.d, now);
  });
  if (missing.length) {
    usage.details += Math.ceil(missing.length / 50);
    try {
      const details = await fetchVideoDetails(key, missing.map((v) => v.id));
      for (const [id, d] of details) setBounded(detailCache, id, { at: now, d }, MAX_VIDEOS);
      detailsChanged();
    } catch (e) {
      errors.push({ channelId: "*", message: `영상 상세 조회 실패: ${(e as Error).message}`, quota: e instanceof QuotaError });
    }
  }
  for (const v of videos) {
    v.isShort = shortCache.get(v.id) ?? v.isShort;
    const d = detailCache.get(v.id)?.d;
    if (!d) continue;
    v.durationSec = d.durationSec;
    // RSS 의 조회수가 있으면 그쪽이 더 최근 값이다(10분 캐시). 이전 영상은 RSS 에 없으므로 영상 정보의 값을 쓴다.
    v.views = v.views ?? d.views;
    v.likes = d.likes;
    v.isLive = d.isLive;
    v.isLiveContent = d.liveContent;
  }
}

/** 검색 결과처럼 피드 밖에서 모은 영상에 조회수·길이·라이브 여부를 채운다(캐시에 없는 50개당 1 unit). 쓴 unit 을 돌려준다. */
export async function fillDetails(key: StoreKey, videos: Video[], errors: FeedError[]): Promise<number> {
  const usage: Usage = { uploads: 0, details: 0 };
  await ensureDetails(key, videos, errors, usage);
  return usage.details;
}

export async function getFeedPage(key: StoreKey, channelIds: string[], q: FeedQuery): Promise<FeedPage> {
  const errors: FeedError[] = [];
  const limit = Math.min(Math.max(q.limit ?? PAGE_SIZE, 1), 60);
  const cursor = q.cursor || null;
  const prefixes = prefixesFor(q.kind);

  await mapLimit(channelIds, 8, async (id) => {
    try {
      await syncRss(id, prefixes, q.force);
    } catch (e) {
      errors.push({ channelId: id, message: (e as Error).message, quota: e instanceof QuotaError });
    }
  });

  let calls = 0;
  const usage: Usage = { uploads: 0, details: 0 };
  const t0 = Date.now();
  for (;;) {
    const live: { id: string; p: Prefix; st: SourceState }[] = [];
    for (const id of channelIds) {
      for (const p of prefixes) {
        const st = sources.get(sourceKey(id, p));
        if (st) live.push({ id, p, st });
      }
    }
    // 더 읽을 게 남은 소스 중 가장 최근까지만 읽은 시각. 이보다 새 영상만 순서가 확정된다.
    const frontier = live.filter((s) => !s.st.exhausted).reduce((m, s) => (s.st.oldest > m ? s.st.oldest : m), "");

    const candidates = newestFirst(live, cursor, frontier);

    const page: Video[] = [];
    while (page.length < limit) {
      // for...of 에서 break 하면 생성기가 닫히므로 next() 로 50개씩 꺼낸다.
      const chunk: Video[] = [];
      for (let r = candidates.next(); !r.done; r = candidates.next()) {
        chunk.push(r.value);
        if (chunk.length === 50) break;
      }
      if (!chunk.length) break;
      await ensureDetails(key, chunk, errors, usage);
      for (const v of chunk) {
        if (!matches(v, q.kind)) continue;
        page.push(v);
        if (page.length === limit) break;
      }
    }

    const done = !frontier;
    if (page.length === limit || done || calls >= MAX_UPLOAD_CALLS_PER_REQUEST) {
      const last = page.at(-1);
      usage.uploads = calls;
      console.log(
        `[feed] channels=${channelIds.length} kind=${q.kind} ` +
          `cursor=${cursor ? cursor.slice(0, 10) : "-"} videos=${page.length} last=${last?.publishedAt.slice(0, 10) ?? "-"} ` +
          `quota=playlistItems:${usage.uploads}+videos:${usage.details} ${Date.now() - t0}ms`,
      );
      return {
        videos: page,
        // 상한에 걸려 멈췄으면 같은 커서로 다시 부르면 이어서 읽는다.
        nextCursor: last ? cursorOf(last) : cursor,
        hasMore: !(done && page.length < limit),
        errors,
      };
    }

    // frontier 를 정하는 소스(가장 최근까지만 읽은 소스)부터 더 읽는다.
    const targets = live
      .filter((s) => !s.st.exhausted)
      .sort((a, b) => b.st.oldest.localeCompare(a.st.oldest))
      .slice(0, Math.min(EXTEND_PARALLEL, MAX_UPLOAD_CALLS_PER_REQUEST - calls));
    calls += targets.length;
    await Promise.all(targets.map((s) => extend(key, s.id, s.p, errors)));
  }
}
