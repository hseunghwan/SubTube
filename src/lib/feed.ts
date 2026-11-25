import { fetchUploadsPage, fetchVideoDetails, type UploadsPrefix, type VideoDetails } from "./google";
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
};

const sources = new Map<string, SourceState>();
const sourceKey = (id: string, p: Prefix) => `${id}:${p}`;
const ALL_PREFIXES: Prefix[] = ["UULF", "UUSH", "UULV"];
const detailCache = new Map<string, { at: number; d: VideoDetails }>();
const DETAIL_TTL_MS = 60 * 60 * 1000;
/** Shorts 여부: RSS 링크(/shorts/) 또는 UUSH 에서 읽었는지로 정한다. */
const shortCache = new Map<string, boolean>();

export type FeedError = { channelId: string; message: string };
export type FeedPage = { videos: Video[]; nextCursor: string | null; hasMore: boolean; errors: FeedError[] };
export type FeedQuery = {
  cursor?: string | null;
  limit?: number;
  kind: FeedKind;
  hideShorts: boolean;
  force: boolean;
};

function prefixesFor(kind: FeedKind, hideShorts: boolean): Prefix[] {
  if (kind === "video") return ["UULF"];
  if (kind === "short") return ["UUSH"];
  if (kind === "live") return ["UULV"];
  return hideShorts ? ["UULF", "UULV"] : ALL_PREFIXES;
}

function matches(v: Video, kind: FeedKind, hideShorts: boolean): boolean {
  if (kind === "short") return v.isShort;
  if (hideShorts && v.isShort) return false;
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

async function syncRss(id: string, prefixes: Prefix[], force: boolean): Promise<void> {
  if (force) for (const p of ALL_PREFIXES) sources.delete(sourceKey(id, p));
  const rss = await fetchChannelFeed(id, force);
  for (const v of rss) shortCache.set(v.id, v.isShort);
  for (const p of prefixes) {
    let st = sources.get(sourceKey(id, p));
    if (!st) {
      st = { videos: new Map(), started: false, exhausted: false, oldest: "" };
      sources.set(sourceKey(id, p), st);
    }
    // RSS 쪽 정보(Shorts 여부, 조회수)가 더 정확하므로 덮어쓴다. 종류가 안 맞는 영상은 페이지를 만들 때 거른다.
    for (const v of rss) st.videos.set(v.id, { ...v, publishedAt: iso(v.publishedAt) });
    if (!st.started) st.exhausted = rss.length < RSS_MAX;
    recomputeOldest(st);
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
      if (!shortCache.has(v.id)) shortCache.set(v.id, p === "UUSH");
      if (!st.videos.has(v.id)) st.videos.set(v.id, { ...v, publishedAt: iso(v.publishedAt) });
    }
    st.started = true;
    st.pageToken = page.nextPageToken;
    st.exhausted = !page.nextPageToken;
    recomputeOldest(st);
  } catch (e) {
    // 해당 종류 영상이 하나도 없는 채널의 플레이리스트는 404. 읽을 수 없으면 RSS 범위까지만 보여 준다.
    st.exhausted = true;
    if (!/ 404:/.test((e as Error).message)) {
      errors.push({ channelId: id, message: `이전 영상 조회 실패: ${(e as Error).message}` });
    }
  }
}

/** 요청 하나가 쓴 YouTube API 호출 수(쿼터 단위와 같다). 로그용. */
type Usage = { uploads: number; details: number };

async function ensureDetails(key: StoreKey, videos: Video[], errors: FeedError[], usage: Usage): Promise<void> {
  const now = Date.now();
  const missing = videos.filter((v) => {
    const c = detailCache.get(v.id);
    return !c || now - c.at > DETAIL_TTL_MS;
  });
  if (missing.length) {
    usage.details += Math.ceil(missing.length / 50);
    try {
      const details = await fetchVideoDetails(key, missing.map((v) => v.id));
      for (const [id, d] of details) detailCache.set(id, { at: now, d });
    } catch (e) {
      errors.push({ channelId: "*", message: `영상 상세 조회 실패: ${(e as Error).message}` });
    }
  }
  for (const v of videos) {
    v.isShort = shortCache.get(v.id) ?? v.isShort;
    const d = detailCache.get(v.id)?.d;
    if (!d) continue;
    v.durationSec = d.durationSec;
    v.views = d.views ?? v.views;
    v.isLive = d.isLive;
    v.isLiveContent = d.liveContent;
  }
}

export async function getFeedPage(key: StoreKey, channelIds: string[], q: FeedQuery): Promise<FeedPage> {
  const errors: FeedError[] = [];
  const limit = Math.min(Math.max(q.limit ?? PAGE_SIZE, 1), 60);
  const cursor = q.cursor || null;
  const prefixes = prefixesFor(q.kind, q.hideShorts);

  await mapLimit(channelIds, 8, async (id) => {
    try {
      await syncRss(id, prefixes, q.force);
    } catch (e) {
      errors.push({ channelId: id, message: (e as Error).message });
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

    const seen = new Set<string>();
    const candidates: Video[] = [];
    for (const { st } of live) {
      for (const v of st.videos.values()) {
        if (seen.has(v.id)) continue;
        if (cursor && !olderThan(v, cursor)) continue;
        if (frontier && v.publishedAt < frontier) continue;
        seen.add(v.id);
        candidates.push({ ...v });
      }
    }
    candidates.sort(byNewest);

    const page: Video[] = [];
    for (let i = 0; i < candidates.length && page.length < limit; i += 50) {
      const chunk = candidates.slice(i, i + 50);
      await ensureDetails(key, chunk, errors, usage);
      for (const v of chunk) {
        if (!matches(v, q.kind, q.hideShorts)) continue;
        page.push(v);
        if (page.length === limit) break;
      }
    }

    const done = !frontier;
    if (page.length === limit || done || calls >= MAX_UPLOAD_CALLS_PER_REQUEST) {
      const last = page.at(-1);
      usage.uploads = calls;
      console.log(
        `[feed] channels=${channelIds.length} kind=${q.kind} hideShorts=${q.hideShorts} ` +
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
