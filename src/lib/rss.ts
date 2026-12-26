import { XMLParser } from "fast-xml-parser";
import { setBounded } from "./bounded";
import type { Video } from "./types";

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@" });

type Cached = { at: number; videos: Video[] };
const cache = new Map<string, Cached>();
const TTL_MS = 10 * 60 * 1000;
/** 채널당 영상 15개(설명 포함, 한국어 설명이면 채널당 최대 100 KB 남짓). 1,000 채널이면 최악 100 MB 안팎. */
const MAX_CHANNELS = 1_000;

type Entry = {
  "yt:videoId": string;
  title: string | number;
  published: string;
  link?: { "@href": string } | { "@href": string }[];
  author?: { name?: string | number };
  "media:group"?: {
    "media:thumbnail"?: { "@url": string };
    "media:description"?: string | number;
    "media:community"?: { "media:statistics"?: { "@views"?: string } };
  };
};

/** 채널 RSS(최근 15개)를 읽는다. API 쿼터를 쓰지 않는다. */
export async function fetchChannelFeed(channelId: string, force = false): Promise<Video[]> {
  const hit = cache.get(channelId);
  if (!force && hit && Date.now() - hit.at < TTL_MS) return hit.videos;

  const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`RSS ${channelId}: HTTP ${res.status}`);
  const xml = parser.parse(await res.text());
  const feed = xml.feed ?? {};
  const raw: Entry[] = feed.entry ? (Array.isArray(feed.entry) ? feed.entry : [feed.entry]) : [];
  const feedAuthor = String(feed.author?.name ?? feed.title ?? "");

  const videos = raw.map((e): Video => {
    const links = Array.isArray(e.link) ? e.link : e.link ? [e.link] : [];
    const href = links[0]?.["@href"] ?? "";
    const id = e["yt:videoId"];
    const views = e["media:group"]?.["media:community"]?.["media:statistics"]?.["@views"];
    return {
      id,
      channelId,
      channelTitle: String(e.author?.name ?? feedAuthor),
      title: String(e.title),
      publishedAt: e.published,
      // hqdefault 는 4:3 레터박스라 16:9 인 mqdefault 를 쓴다.
      thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
      views: views ? Number(views) : undefined,
      isShort: href.includes("/shorts/"),
      description: String(e["media:group"]?.["media:description"] ?? "").slice(0, 5000),
    };
  });
  setBounded(cache, channelId, { at: Date.now(), videos }, MAX_CHANNELS);
  return videos;
}

/** 캐시에 있는 RSS 에 이 영상이 있으면 그 채널. */
export function rssVideoChannel(videoId: string): { id: string; title: string } | null {
  for (const { videos } of cache.values()) {
    const v = videos.find((x) => x.id === videoId);
    if (v) return { id: v.channelId, title: v.channelTitle };
  }
  return null;
}

/** 동시 요청 수를 제한해서 map. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
