import { fetchUploadsPage, fetchVideoDetails, type VideoDetails } from "./google";
import { fetchChannelFeed, mapLimit } from "./rss";
import type { StoreKey } from "./store";
import type { Video } from "./types";

/*
 * 무한 스크롤 피드.
 *
 * 채널마다 RSS(최근 15개, 쿼터 없음)를 먼저 읽고, 그보다 오래된 영상이 필요해지면 그 채널의
 * uploads 플레이리스트(playlistItems.list, 50개당 1 unit)를 이어서 읽어 채널별 목록에 붙인다.
 * Shorts 를 숨길 때는 일반 영상만 담긴 UULF 플레이리스트를, 보일 때는 전체 UU 플레이리스트를 읽는다.
 *
 * 여러 채널을 시간순으로 합칠 때, 아직 더 오래된 영상이 남은 채널들 가운데 "가장 최근까지만 읽은"
 * 채널의 마지막 시각(frontier)보다 새 영상만 순서가 확정된다. 페이지를 채울 만큼 확정된 영상이 없으면
 * frontier 를 정하는 채널부터 플레이리스트를 더 읽는다.
 */

export const PAGE_SIZE = 30;
const RSS_MAX = 15; // YouTube RSS 는 채널당 최근 15개만 준다
const MAX_UPLOAD_CALLS_PER_REQUEST = 24; // 한 페이지 요청에서 쓰는 playlistItems 호출 상한
const EXTEND_PARALLEL = 8;
const SHORT_MAX_SEC = 180; // Shorts 최대 길이. 이보다 길면 확인 없이 일반 영상

type ChannelState = {
  videos: Map<string, Video>;
  /** 플레이리스트를 한 번이라도 읽었는지. 읽은 뒤에는 RSS 개수로 끝을 판단하지 않는다. */
  started: boolean;
  pageToken?: string;
  exhausted: boolean;
  oldest: string; // 지금까지 읽은 가장 오래된 publishedAt(ISO). 영상이 없으면 ""
};

/** 키: `${channelId}:${mode}` — mode "long"(UULF, Shorts 제외) | "all"(UU) */
const states = new Map<string, ChannelState>();
type Mode = "long" | "all";
const stateKey = (id: string, mode: Mode) => `${id}:${mode}`;
const detailCache = new Map<string, { at: number; d: VideoDetails }>();
const DETAIL_TTL_MS = 60 * 60 * 1000;
const shortCache = new Map<string, boolean>();

export type FeedError = { channelId: string; message: string };
export type FeedPage = { videos: Video[]; nextCursor: string | null; hasMore: boolean; errors: FeedError[] };
export type FeedQuery = { cursor?: string | null; limit?: number; hideShorts: boolean; force: boolean };

const iso = (s: string) => {
  const t = Date.parse(s);
  return Number.isNaN(t) ? s : new Date(t).toISOString();
};

export const cursorOf = (v: Video) => `${v.publishedAt}|${v.id}`;

/** 최신순 정렬 키에서 a 가 b 보다 뒤(더 오래됨)인가 */
function olderThan(v: Video, cursor: string): boolean {
  const [at, id] = splitCursor(cursor);
  return v.publishedAt < at || (v.publishedAt === at && v.id < id);
}

function splitCursor(c: string): [string, string] {
  const i = c.lastIndexOf("|");
  return i < 0 ? [c, ""] : [c.slice(0, i), c.slice(i + 1)];
}

const byNewest = (a: Video, b: Video) => b.publishedAt.localeCompare(a.publishedAt) || b.id.localeCompare(a.id);

function recomputeOldest(st: ChannelState) {
  let oldest = "";
  for (const v of st.videos.values()) if (!oldest || v.publishedAt < oldest) oldest = v.publishedAt;
  st.oldest = oldest;
}

async function syncRss(id: string, mode: Mode, force: boolean): Promise<void> {
  if (force) {
    states.delete(stateKey(id, "long"));
    states.delete(stateKey(id, "all"));
  }
  const rss = await fetchChannelFeed(id, force);
  let st = states.get(stateKey(id, mode));
  if (!st) {
    st = { videos: new Map(), started: false, exhausted: false, oldest: "" };
    states.set(stateKey(id, mode), st);
  }
  for (const v of rss) {
    shortCache.set(v.id, v.isShort);
    if (mode === "long" && v.isShort) continue;
    // RSS 쪽 정보(Shorts 여부, 조회수)가 더 정확하므로 덮어쓴다.
    st.videos.set(v.id, { ...v, publishedAt: iso(v.publishedAt) });
  }
  if (!st.started) st.exhausted = rss.length < RSS_MAX;
  recomputeOldest(st);
}

const extending = new Map<string, Promise<void>>();

/** 같은 채널을 동시에 두 번 읽지 않도록 진행 중인 요청을 공유한다. */
function extend(key: StoreKey, id: string, mode: Mode, errors: FeedError[]): Promise<void> {
  const k = stateKey(id, mode);
  const running = extending.get(k);
  if (running) return running;
  const p = extendOnce(key, id, mode, errors).finally(() => extending.delete(k));
  extending.set(k, p);
  return p;
}

async function extendOnce(key: StoreKey, id: string, mode: Mode, errors: FeedError[]): Promise<void> {
  const st = states.get(stateKey(id, mode));
  if (!st || st.exhausted) return;
  try {
    const page = await fetchUploadsPage(key, id, mode === "long" ? "UULF" : "UU", st.pageToken);
    for (const v of page.videos) {
      if (mode === "long") shortCache.set(v.id, false);
      if (!st.videos.has(v.id)) st.videos.set(v.id, { ...v, publishedAt: iso(v.publishedAt) });
    }
    st.started = true;
    st.pageToken = page.nextPageToken;
    st.exhausted = !page.nextPageToken;
    recomputeOldest(st);
  } catch (e) {
    // 플레이리스트가 없거나(일반 영상이 하나도 없는 채널의 UULF 는 404) 읽을 수 없으면 RSS 범위까지만 보여 준다.
    st.exhausted = true;
    if (!/ 404:/.test((e as Error).message)) errors.push({ channelId: id, message: `이전 영상 조회 실패: ${(e as Error).message}` });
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
    const d = detailCache.get(v.id)?.d;
    if (!d) continue;
    v.durationSec = d.durationSec;
    v.views = d.views ?? v.views;
    v.isLive = d.isLive;
  }
}

/** 플레이리스트로 읽은 영상은 Shorts 여부가 없어서, 짧은 영상만 /shorts/ 주소가 열리는지로 확인한다. */
async function classifyShorts(videos: Video[]): Promise<void> {
  const unknown = videos.filter((v) => !shortCache.has(v.id));
  await mapLimit(unknown, 8, async (v) => {
    if (v.durationSec === undefined || v.durationSec > SHORT_MAX_SEC || v.isLive) {
      shortCache.set(v.id, false);
      return;
    }
    try {
      const res = await fetch(`https://www.youtube.com/shorts/${v.id}`, { method: "HEAD", redirect: "manual" });
      shortCache.set(v.id, res.status === 200);
    } catch {
      // 확인 실패는 캐시하지 않고 이번에는 일반 영상으로 둔다.
    }
  });
  for (const v of videos) v.isShort = shortCache.get(v.id) ?? false;
}

export async function getFeedPage(key: StoreKey, channelIds: string[], q: FeedQuery): Promise<FeedPage> {
  const errors: FeedError[] = [];
  const limit = Math.min(Math.max(q.limit ?? PAGE_SIZE, 1), 60);
  const cursor = q.cursor || null;

  const mode: Mode = q.hideShorts ? "long" : "all";
  await mapLimit(channelIds, 8, async (id) => {
    try {
      await syncRss(id, mode, q.force);
    } catch (e) {
      errors.push({ channelId: id, message: (e as Error).message });
    }
  });

  let calls = 0;
  const usage: Usage = { uploads: 0, details: 0 };
  const t0 = Date.now();
  for (;;) {
    const live = channelIds.map((id) => states.get(stateKey(id, mode))).filter((s): s is ChannelState => !!s);
    // 더 읽을 게 남은 채널 중 가장 최근까지만 읽은 시각. 이보다 새 영상만 순서가 확정된다.
    const frontier = live.filter((s) => !s.exhausted).reduce((m, s) => (s.oldest > m ? s.oldest : m), "");

    const candidates: Video[] = [];
    for (const s of live) {
      for (const v of s.videos.values()) {
        if (cursor && !olderThan(v, cursor)) continue;
        if (frontier && v.publishedAt < frontier) continue;
        candidates.push({ ...v });
      }
    }
    candidates.sort(byNewest);

    const page: Video[] = [];
    for (let i = 0; i < candidates.length && page.length < limit; i += 50) {
      const chunk = candidates.slice(i, i + 50);
      await ensureDetails(key, chunk, errors, usage);
      await classifyShorts(chunk);
      for (const v of chunk) {
        if (q.hideShorts && v.isShort) continue;
        page.push(v);
        if (page.length === limit) break;
      }
    }

    const done = !frontier;
    if (page.length === limit || done || calls >= MAX_UPLOAD_CALLS_PER_REQUEST) {
      const last = page.at(-1);
      usage.uploads = calls;
      console.log(
        `[feed] channels=${channelIds.length} mode=${mode} cursor=${cursor ? cursor.slice(0, 10) : "-"} ` +
          `videos=${page.length} last=${last?.publishedAt.slice(0, 10) ?? "-"} quota=playlistItems:${usage.uploads}+videos:${usage.details} ${Date.now() - t0}ms`,
      );
      return {
        videos: page,
        // 상한에 걸려 멈췄으면 같은 커서로 다시 부르면 이어서 읽는다.
        nextCursor: last ? cursorOf(last) : cursor,
        hasMore: !(done && page.length < limit),
        errors,
      };
    }

    // frontier 를 정하는 채널(가장 최근까지만 읽은 채널)부터 더 읽는다.
    const targets = live
      .filter((s) => !s.exhausted)
      .sort((a, b) => b.oldest.localeCompare(a.oldest))
      .slice(0, Math.min(EXTEND_PARALLEL, MAX_UPLOAD_CALLS_PER_REQUEST - calls));
    const ids = channelIds.filter((id) => targets.includes(states.get(stateKey(id, mode))!));
    calls += ids.length;
    await Promise.all(ids.map((id) => extend(key, id, mode, errors)));
  }
}
