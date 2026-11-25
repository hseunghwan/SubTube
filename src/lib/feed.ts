import { fetchVideoDetails, type VideoDetails } from "./google";
import { fetchChannelFeed, mapLimit } from "./rss";
import type { StoreKey } from "./store";
import type { Video } from "./types";

const detailCache = new Map<string, { at: number; d: VideoDetails }>();
const DETAIL_TTL_MS = 60 * 60 * 1000;
export const FEED_LIMIT = 300;

export type FeedResult = { videos: Video[]; errors: { channelId: string; message: string }[] };

export async function buildFeed(key: StoreKey, channelIds: string[], force: boolean): Promise<FeedResult> {
  const errors: FeedResult["errors"] = [];
  const lists = await mapLimit(channelIds, 8, async (id) => {
    try {
      return await fetchChannelFeed(id, force);
    } catch (e) {
      errors.push({ channelId: id, message: (e as Error).message });
      return [];
    }
  });
  const videos = lists
    .flat()
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, FEED_LIMIT);

  // 길이/라이브 여부만 videos.list 로 보강. 이미 본 영상은 메모리 캐시로 쿼터를 아낀다.
  const now = Date.now();
  const missing = videos.filter((v) => {
    const c = detailCache.get(v.id);
    return !c || now - c.at > DETAIL_TTL_MS;
  });
  if (missing.length) {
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
  return { videos, errors };
}
