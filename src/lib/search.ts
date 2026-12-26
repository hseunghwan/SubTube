import { mkdirSync } from "fs";
import path from "path";
import { Backfiller, type FetchUploads } from "./backfill";
import { config, isMockMode, searchConfig } from "./config";
import { fillDetails, type FeedError } from "./feed";
import { fetchUploadsPage, QuotaError, quotaMeter, YouTubeApiError } from "./google";
import { mockDetails, MockNotFoundError, mockUploadsPage, mockVideos } from "./mock";
import { quotaDay } from "./quota";
import { fetchChannelFeed, mapLimit, rssVideoChannel } from "./rss";
import { SearchIndex, type IndexKind } from "./searchIndex";
import { queryTerms } from "./searchText";
import { MOCK_KEY, type StoreKey } from "./store";
import type { FeedKind, Video } from "./types";

/*
 * 서버 검색. 사용자가 고른 채널들의 업로드 영상 전체(백필)와 RSS 로 들어온 새 영상을 색인(lib/searchIndex.ts)에서 찾는다.
 * 백필(lib/backfill.ts)은 서버 안에서 몇 초에 한 페이지씩 돈다. 검색어는 어디에도 기록하지 않는다(로그 포함).
 */

const DAY = 86_400_000;
/** YouTube API 정책: API 로 받은 데이터는 30일 넘게 두지 않는다. 그 전에 다시 받도록 25일마다 처음부터 다시 받는다. */
const MAX_AGE_MS = 30 * DAY;
const REFRESH_MS = 25 * DAY;
/** 30일 동안 아무도 피드·검색에 쓰지 않은 채널은 색인에서 지운다. */
const UNWANTED_MS = 30 * DAY;
const RETRY_MS = 6 * 3600_000;
/** 백필 한 페이지 간격. 하루 예산 3,000 unit 이면 4시간 남짓에 다 쓴다. 목업은 화면에서 진행을 볼 수 있게 빠르게. */
const TICK_MS = isMockMode() ? 400 : 5_000;
const PURGE_EVERY_MS = 3600_000;
/** 채널을 쓴 시각은 하루에 한 번만 고쳐 쓴다(피드를 열 때마다 쓰지 않게). */
const WANT_EVERY_MS = DAY;

/** 공개 데이터 캐시 폴더(lib/diskCache.ts 와 같은 곳). 백업(deploy/linux/backup.sh)에서 빠지고, 지워도 다시 받는다. */
const CACHE_DIR = path.join(config.dataDir, "cache");
let index: SearchIndex | null = null;
function getIndex(): SearchIndex {
  if (index) return index;
  mkdirSync(CACHE_DIR, { recursive: true, mode: 0o700 });
  return (index = new SearchIndex(path.join(CACHE_DIR, isMockMode() ? "search.mock.db" : "search.db")));
}

/** 공개 API 키가 거절될 때 대신 쓸 사용자(그 채널을 마지막으로 쓴 사람). 메모리에만 둔다. */
const viaUser = new Map<string, StoreKey>();
let lastUser: StoreKey | null = null;

/** 계정 삭제: 이 사용자와 채널의 연결을 지운다. */
export function forgetSearchUser(key: StoreKey) {
  for (const [id, k] of viaUser) if (k === key) viaUser.delete(id);
  if (lastUser === key) lastUser = null;
}

/** 지금 메모리에 연결이 남아 있는 사용자들. */
export function searchUsers(): Set<StoreKey> {
  return new Set(lastUser ? [...viaUser.values(), lastUser] : viaUser.values());
}

const PREFIX: Record<IndexKind, "UULF" | "UUSH" | "UULV"> = { video: "UULF", short: "UUSH", live: "UULV" };

const fetchReal: FetchUploads = async (channelId, kind, pageToken) => {
  const key = viaUser.get(channelId) ?? lastUser ?? MOCK_KEY;
  return fetchUploadsPage(key, channelId, PREFIX[kind], pageToken);
};
const fetchMock: FetchUploads = async (channelId, kind, pageToken) => mockUploadsPage(channelId, kind, pageToken);

let backfiller: Backfiller | null = null;
let ticking = false;
let lastPurge = 0;

function startBackfill() {
  if (backfiller) return;
  const mock = isMockMode();
  let mockUnits = { day: "", units: 0 };
  backfiller = new Backfiller(getIndex(), mock ? fetchMock : fetchReal, {
    dailyUnits: searchConfig.dailyUnits,
    stopAtTotal: searchConfig.stopAtTotal,
    channelCap: searchConfig.channelCap,
    refreshMs: REFRESH_MS,
    retryMs: RETRY_MS,
    // 목업은 YouTube 를 부르지 않으므로 백필이 쓴 만큼만 센다.
    totalUsedToday: () => (mock ? (mockUnits.day === quotaDay() ? mockUnits.units : 0) : quotaMeter.today().units),
    day: quotaDay,
    isNotFound: (e) => e instanceof MockNotFoundError || (e instanceof YouTubeApiError && e.status === 404),
    isQuota: (e) => e instanceof QuotaError,
  });
  const bf = backfiller;
  setInterval(async () => {
    if (ticking) return;
    ticking = true;
    try {
      const now = Date.now();
      if (now - lastPurge > PURGE_EVERY_MS) {
        lastPurge = now;
        const p = getIndex().purge(now, MAX_AGE_MS, UNWANTED_MS);
        if (p.videos || p.channels) console.log(`[search] purge videos=${p.videos} channels=${p.channels} reopened=${p.reopened}`);
      }
      const r = await bf.step(now);
      if (mock && (r === "fetched" || r === "completed" || r === "error")) {
        const d = quotaDay(now);
        mockUnits = { day: d, units: (mockUnits.day === d ? mockUnits.units : 0) + 1 };
      }
    } catch (e) {
      console.error("[search] backfill:", (e as Error).message);
    } finally {
      ticking = false;
    }
  }, TICK_MS).unref();
}

const wantedAt = new Map<string, number>();

/** 피드·검색 요청마다: 이 사용자의 채널을 색인 대상으로 둔다(새 채널이면 백필이 시작된다). */
export function wantChannels(key: StoreKey, channelIds: string[]) {
  if (!channelIds.length) return;
  const now = Date.now();
  lastUser = key;
  for (const id of channelIds) viaUser.set(id, key);
  if (viaUser.size > 20_000) viaUser.delete(viaUser.keys().next().value as string);
  const stale = channelIds.filter((id) => now - (wantedAt.get(id) ?? 0) > WANT_EVERY_MS);
  if (stale.length) {
    getIndex().want(stale, now);
    for (const id of stale) wantedAt.set(id, now);
  }
  startBackfill();
}

/** 이미 가진 데이터(색인, RSS 캐시)로 아는 영상의 채널. 모르면 null. 할당량을 쓰지 않는다. */
export function cachedVideoChannel(videoId: string): { id: string; title: string } | null {
  return getIndex().channelOf(videoId) ?? rssVideoChannel(videoId);
}

/** RSS 배열마다 한 번만 색인에 넣는다(10분 캐시 동안 같은 배열이 다시 온다). */
const ingested = new WeakSet<Video[]>();

async function ingestRss(channelIds: string[]) {
  const ix = getIndex();
  if (isMockMode()) {
    const recent = mockVideos(channelIds);
    ix.upsert(recent.map((v) => ({ v, kind: v.isShort ? "short" : "video" })), Date.now(), "rss");
    return;
  }
  // RSS 는 할당량을 쓰지 않는다. 피드가 방금 읽었으면 캐시에서 바로 온다.
  await mapLimit(channelIds, 8, async (id) => {
    try {
      const rss = await fetchChannelFeed(id);
      if (ingested.has(rss)) return;
      ingested.add(rss);
      ix.upsert(rss.map((v) => ({ v, kind: v.isShort ? "short" : "video" })), Date.now(), "rss");
    } catch {
      // RSS 가 잠깐 안 되면 색인에 있는 것만으로 찾는다.
    }
  });
}

export type SearchPage = {
  videos: Video[];
  nextCursor: string | null;
  hasMore: boolean;
  /** 조건에 맞는 전체 개수(첫 페이지 기준) */
  total: number;
  /** 옛 영상을 아직 받는 중인 채널이 있다 */
  pending: boolean;
  errors: FeedError[];
};

export const SEARCH_PAGE_SIZE = 30;

export async function searchVideos(
  key: StoreKey,
  channelIds: string[],
  q: { q: string; kind: FeedKind; cursor?: string | null; limit?: number },
): Promise<SearchPage> {
  const t0 = Date.now();
  const terms = queryTerms(q.q);
  const errors: FeedError[] = [];
  if (!terms.length || !channelIds.length) return { videos: [], nextCursor: null, hasMore: false, total: 0, pending: false, errors };
  wantChannels(key, channelIds);
  await ingestRss(channelIds);
  const ix = getIndex();
  const limit = Math.min(Math.max(q.limit ?? SEARCH_PAGE_SIZE, 1), 60);
  const r = ix.search({ channelIds, terms, kind: q.kind, cursor: q.cursor, limit });
  const videos: Video[] = r.videos.map((v) => ({
    id: v.id,
    channelId: v.channelId,
    channelTitle: v.channelTitle,
    title: v.title,
    publishedAt: v.publishedAt,
    thumbnail: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`,
    isShort: v.kind === "short",
    isLiveContent: v.kind === "live",
    description: v.description,
  }));
  let units = 0;
  if (key === MOCK_KEY) {
    for (const v of videos) Object.assign(v, mockDetails(v.id, v.channelId, v.isShort));
  } else {
    // 조회수·길이는 결과로 보여 줄 영상에만 채운다(캐시에 없는 50개당 1 unit).
    units = await fillDetails(key, videos, errors);
    // 색인의 종류가 더 확실하다(영상 정보의 Shorts 판정은 RSS 링크에 기대므로 옛 영상에는 없다).
    r.videos.forEach((x, i) => (videos[i].isShort ||= x.kind === "short"));
  }
  const pending = ix.pendingChannels(channelIds).length > 0;
  // 검색어는 남기지 않는다. 개수와 시간만.
  console.log(
    `[search] channels=${channelIds.length} kind=${q.kind} terms=${terms.length} page=${q.cursor ? "next" : "first"} ` +
      `results=${videos.length}/${r.total} pending=${pending} quota=videos:${units} ${Date.now() - t0}ms`,
  );
  return { videos, nextCursor: r.nextCursor, hasMore: !!r.nextCursor, total: r.total, pending, errors };
}
