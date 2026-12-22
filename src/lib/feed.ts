import { existsSync, rmSync } from "fs";
import path from "path";
import { config } from "./config";
import { persistEntries, readEntries } from "./diskCache";
import { FeedEngine, type FeedError, type FeedQuery, type FeedPage, type SavedSource, type VideoDetails } from "./feedEngine";
import { fetchUploadsPage, fetchVideoDetails, QuotaError } from "./google";
import { fetchChannelFeed } from "./rss";
import type { StoreKey } from "./store";
import type { Video } from "./types";

// 무한 스크롤 피드. 동작은 feedEngine.ts 에 있고, 여기서는 YouTube 호출과 디스크 저장을 붙인다.

export { cursorOf, PAGE_SIZE, type FeedError, type FeedPage } from "./feedEngine";

/**
 * 플레이리스트 영상을 들고 있는 상한(1 GB 서버, V8 힙 384 MB). 근거(2026-12-22 측정):
 * - 영상 하나가 힙에서 약 4.3 KB(설명 평균 700자 안팎, 한국어가 섞이면 문자열이 2바이트), 저장 파일에서 약 1.5 KB.
 * - 운영 VM 에서 (예전) sources.json 5.2 MB 를 JSON.parse 180 ms, stringify 97 ms(MB 당 약 35 ms, 19 ms). 둘 다 동기라 그동안 요청이 멈춘다.
 * - 전체 20,000개 = 힙 약 86 MB, feed-pages.json 약 29 MB(읽기 약 1초는 시작 때만, 쓰기 약 0.6초는 바뀐 때 5분마다).
 *   RSS 캐시(최대 1,000채널×15개)와 영상 정보(200,000개)를 더해도 힙 384 MB 의 절반 아래다.
 * - 소스 하나 1,000개(20페이지): 운영에서 가장 깊게 읽은 소스가 261개. 상한을 넘게 내려가도 피드는 이어지고,
 *   내려놓은 페이지를 다시 지나갈 때 그 페이지만 다시 읽는다(50개당 1 unit).
 * - 자리(토큰·시각)만 남기는 페이지는 소스당 2,000개(영상 10만 개 깊이)까지.
 */
const engine = new FeedEngine(
  {
    fetchRss: (id, force) => fetchChannelFeed(id, force),
    fetchUploads: (key, id, prefix, token) => fetchUploadsPage(key, id, prefix, token),
    fetchDetails: (key, ids) => fetchVideoDetails(key, ids),
    isQuota: (e) => e instanceof QuotaError,
    log: (line) => console.log(line),
  },
  { perSource: 1_000, total: 20_000, maxPages: 2_000 },
);

/*
 * 재시작해도 할당량을 다시 쓰지 않도록 영상 정보와 '이전 영상'(playlistItems 로 읽은 페이지)을 디스크에 둔다.
 * RSS 로만 채운 소스는 무료라 저장하지 않는다. 받은 지 30일 넘은 것은 읽을 때와 쓸 때 버린다(diskCache.ts, 페이지마다).
 *
 * 페이지 파일은 feed-pages.json 이다. 예전 sources.json 은 소스 전체에 받은 시각이 하나뿐이고 페이지를 더 읽을 때마다
 * 새로 찍혀서 실제로 언제 받은 영상인지 알 수 없으므로 읽지 않고 지운다(필요한 페이지는 다시 읽는다). 이름을 바꾼 것은
 * 예전 버전으로 되돌려도 그 버전이 새 형식을 읽다 멈추지 않게 하려는 것이다.
 */
const CACHE_DIR = path.join(config.dataDir, "cache");
engine.restoreDetails(readEntries<VideoDetails>(CACHE_DIR, "details"));
engine.restoreSources(readEntries<SavedSource>(CACHE_DIR, "feed-pages"));
const legacy = path.join(CACHE_DIR, "sources.json");
if (existsSync(legacy)) {
  rmSync(legacy, { force: true });
  console.log("[feed] 예전 sources.json 을 지움(받은 시각을 알 수 없음, 필요한 페이지는 다시 읽음)");
}
engine.onDetailsChanged = persistEntries<VideoDetails>(CACHE_DIR, "details", 200_000, () => engine.savedDetails());
engine.onSourcesChanged = persistEntries<SavedSource>(CACHE_DIR, "feed-pages", 3_000, () => engine.savedSources());

export function feedStats() {
  return engine.stats();
}

/** 검색 결과처럼 피드 밖에서 모은 영상에 조회수·길이·라이브 여부를 채운다(캐시에 없는 50개당 1 unit). 쓴 unit 을 돌려준다. */
export async function fillDetails(key: StoreKey, videos: Video[], errors: FeedError[]): Promise<number> {
  const usage = { details: 0 };
  await engine.ensureDetails(key, videos, errors, usage);
  return usage.details;
}

export async function getFeedPage(key: StoreKey, channelIds: string[], q: FeedQuery): Promise<FeedPage> {
  return engine.getPage(key, channelIds, q);
}
