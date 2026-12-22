// 무한 스크롤 피드의 핵심 동작. 가져오기(RSS, playlistItems, videos.list)는 밖에서 넣어 주므로 `node --test` 로 바로 시험한다.
// feed.ts 가 실제 YouTube 호출과 디스크 저장을 붙인다.
//
// 채널마다 RSS(최근 15개, 쿼터 없음)를 먼저 읽고, 그보다 오래된 영상이 필요해지면 YouTube 가 채널마다 자동으로
// 만드는 업로드 플레이리스트(playlistItems.list, 50개당 1 unit)를 이어서 읽는다.
//   UULF: 일반 영상(Shorts·라이브 제외) / UUSH: Shorts / UULV: 라이브
// 칩(전체·동영상·Shorts·라이브)에 필요한 플레이리스트만 읽으므로 Shorts 여부를 따로 확인할 필요가 없다.
//
// 각 (채널, 플레이리스트)를 "소스"라 부른다. 소스는 플레이리스트를 50개씩 읽은 "페이지"를 순서대로 가진다.
// 페이지마다 받은 시각(at)을 따로 둔다:
//   - 30일 규칙(YouTube API 정책): 받은 지 30일 넘은 페이지가 생기면 그 페이지부터 뒤를 모두 버리고, 필요할 때 다시 읽는다.
//     페이지를 더 읽어도 앞 페이지의 받은 시각은 바뀌지 않는다.
//   - 영상 수 상한: 소스마다 perSource 개, 모든 소스를 합쳐 total 개까지만 영상을 들고 있는다. 넘으면 가장 오래 안 쓴
//     페이지의 영상을 내려놓고 자리(토큰·처음과 끝 시각)만 남긴다. 그 자리를 다시 지나가면 그 페이지만 다시 읽는다(1 unit).
//
// 여러 소스를 시간순으로 합칠 때, 아직 더 읽을 게 남은 소스들 가운데 "커서 아래로 이어서 들고 있는 영상의 가장 오래된
// 시각"(edge)이 가장 최근인 것이 frontier 다. frontier 보다 새 영상만 순서가 확정된다. 페이지를 채울 만큼 확정된 영상이
// 없으면 frontier 를 정하는 소스부터 다음 페이지(또는 내려놓은 페이지)를 읽는다.
import { setBounded } from "./bounded.ts";
import { detailTtlMs } from "./cachePolicy.ts";
import type { FeedKind, Video } from "./types.ts";

export type Prefix = "UULF" | "UUSH" | "UULV";
export type VideoDetails = { durationSec?: number; views?: number; likes?: number; isLive: boolean; liveContent: boolean };

export type FeedDeps = {
  /** 채널 RSS(최근 15개). force 면 캐시를 건너뛴다. 같은 배열이 다시 오면 바뀐 것이 없다. */
  fetchRss: (channelId: string, force: boolean) => Promise<Video[]>;
  /** 플레이리스트 한 페이지(50개, 1 unit). 해당 종류 영상이 없으면 404 오류. key 는 요청한 사용자(공개 API 키가 거절될 때 쓰는 토큰). */
  fetchUploads: (key: string, channelId: string, prefix: Prefix, pageToken?: string) => Promise<{ videos: Video[]; nextPageToken?: string }>;
  /** videos.list(50개당 1 unit) */
  fetchDetails: (key: string, ids: string[]) => Promise<Map<string, VideoDetails>>;
  isQuota: (e: unknown) => boolean;
  now?: () => number;
  log?: (line: string) => void;
};

export type FeedLimits = {
  /** 소스 하나가 들고 있는 플레이리스트 영상 수 */
  perSource: number;
  /** 모든 소스를 합친 플레이리스트 영상 수 */
  total: number;
  /** 소스 하나가 기억하는 페이지 자리 수(영상은 없이 토큰·시각만). 넘으면 그 아래는 끝으로 본다. */
  maxPages: number;
};

export const PAGE_SIZE = 30;
export const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const RSS_MAX = 15; // YouTube RSS 는 채널당 최근 15개만 준다
/** RSS 로 모은 영상은 최근 것부터 이만큼만 둔다(RSS 를 읽을 때마다 쌓이지 않게). */
const RSS_KEEP = 60;
const MAX_UPLOAD_CALLS_PER_REQUEST = 24; // 한 페이지 요청에서 쓰는 playlistItems 호출 상한
const EXTEND_PARALLEL = 8;
const MAX_SOURCES = 3_000;
const MAX_DETAILS = 200_000;
const SWEEP_EVERY_MS = 60 * 60 * 1000;
/** 소스 상한으로 내려놓을 때 가장 늦게 내려놓는 앞쪽 페이지 수(최근 200개) */
const HEAD_PAGES = 4;

type Page = {
  /** 이 페이지를 읽는 토큰. 첫 페이지는 없음 */
  token?: string;
  next?: string;
  /** 페이지 안 가장 새것·가장 오래된 것의 게시 시각(ISO). 영상을 내려놓아도 남는다 */
  newest: string;
  oldest: string;
  /** 받은 시각(epoch ms). 다시 읽으면 새로 찍힌다 */
  at: number;
  /** 마지막으로 쓴 순서(내려놓을 페이지 고르기) */
  used: number;
  /** null 이면 내려놓은 페이지 */
  videos: Video[] | null;
};

type Source = {
  key: string;
  channelId: string;
  prefix: Prefix;
  rss: Map<string, Video>;
  rssRef?: Video[];
  /** RSS 가 15개보다 적었다(플레이리스트를 읽지 않아도 끝) */
  rssShort: boolean;
  pages: Page[];
  /** 마지막 페이지 다음이 없다(또는 404) */
  ended: boolean;
  sorted?: Video[];
};

/** 저장 형식(feed-pages.json 항목). at 은 가장 먼저 받은 페이지의 시각이라 30일 규칙이 그 페이지 기준으로 걸린다. */
export type SavedSource = {
  version: 2;
  pages: { token?: string; next?: string; newest: string; oldest: string; at: number; videos: Video[] | null }[];
  ended: boolean;
};

/** 채널별 오류. message 는 운영 기록용이고 화면에는 채널 이름만 보인다. quota 는 YouTube 일일 할당량 초과. */
export type FeedError = { channelId: string; message: string; quota?: boolean };
export type FeedPage = { videos: Video[]; nextCursor: string | null; hasMore: boolean; errors: FeedError[] };
export type FeedQuery = { cursor?: string | null; limit?: number; kind: FeedKind; force: boolean };

export function prefixesFor(kind: FeedKind): Prefix[] {
  if (kind === "video") return ["UULF"];
  if (kind === "short") return ["UUSH"];
  if (kind === "live") return ["UULV"];
  return ["UULF", "UUSH", "UULV"];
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
const cursorAt = (cursor: string) => {
  const i = cursor.lastIndexOf("|");
  return i < 0 ? cursor : cursor.slice(0, i);
};

/** 최신순 정렬에서 v 가 cursor 보다 뒤(더 오래됨)인가 */
function olderThan(v: Video, cursor: string): boolean {
  const i = cursor.lastIndexOf("|");
  const at = i < 0 ? cursor : cursor.slice(0, i);
  const id = i < 0 ? "" : cursor.slice(i + 1);
  return v.publishedAt < at || (v.publishedAt === at && v.id < id);
}

const byNewest = (a: Video, b: Video) => b.publishedAt.localeCompare(a.publishedAt) || b.id.localeCompare(a.id);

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
 * 페이지를 채울 만큼만 꺼내므로 모든 후보를 복사해 정렬하지 않는다. 시각이 같으면 앞쪽 소스가 먼저다.
 */
function* newestFirst(arrs: Video[][], cursor: string | null, frontier: string): Generator<Video> {
  type Head = { arr: Video[]; i: number; order: number };
  const before = (a: Head, b: Head) => {
    const c = byNewest(a.arr[a.i], b.arr[b.i]);
    return c < 0 || (c === 0 && a.order < b.order);
  };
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
  arrs.forEach((arr, order) => {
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

/** 커서 아래로 이어서 들고 있는 범위. edge 보다 새 영상은 빠짐없이 있다. need: 더 읽을 곳(내려놓은 페이지 번호, 또는 "next"). */
type Reach = { edge: string; need: number | "next" | null };

export class FeedEngine {
  private readonly deps: FeedDeps;
  readonly limits: FeedLimits;
  private readonly sources = new Map<string, Source>();
  private readonly details = new Map<string, { at: number; d: VideoDetails }>();
  /** Shorts 여부: RSS 링크(/shorts/) 또는 UUSH 에서 읽었는지로 정한다. */
  private readonly shorts = new Map<string, boolean>();
  private readonly extending = new Map<string, Promise<void>>();
  /** RSS 배열마다 Shorts 여부를 한 번만 기록한다(같은 캐시 배열이 요청마다 다시 온다). */
  private readonly shortsRecorded = new WeakSet<Video[]>();
  private loaded = 0;
  private useClock = 0;
  private lastSweep = 0;
  /** 디스크에 저장할 것이 바뀌었을 때 부른다(feed.ts 가 넣는다). */
  onSourcesChanged: () => void = () => {};
  onDetailsChanged: () => void = () => {};

  constructor(deps: FeedDeps, limits: FeedLimits) {
    this.deps = deps;
    this.limits = limits;
  }

  private now() {
    return this.deps.now ? this.deps.now() : Date.now();
  }

  /* ---------- 상태 보기(운영·시험) ---------- */

  stats() {
    let pages = 0;
    let stubs = 0;
    for (const st of this.sources.values()) {
      for (const p of st.pages) {
        pages++;
        if (!p.videos) stubs++;
      }
    }
    return { sources: this.sources.size, pages, unloadedPages: stubs, videos: this.loaded, details: this.details.size };
  }

  /* ---------- 저장·복원 ---------- */

  /** feed-pages.json 에 쓸 항목. 플레이리스트를 한 번이라도 읽은 소스만. 항목의 at 은 가장 오래전에 받은 페이지의 시각. */
  *savedSources(): Generator<[string, { at: number; v: SavedSource }]> {
    for (const st of this.sources.values()) {
      if (!st.pages.length) continue;
      const pages = st.pages.map((p) => ({
        token: p.token,
        next: p.next,
        newest: p.newest,
        oldest: p.oldest,
        at: p.at,
        videos: p.videos && p.videos.map((v) => ({ ...v, isShort: this.shorts.get(v.id) ?? v.isShort })),
      }));
      yield [st.key, { at: Math.min(...pages.map((p) => p.at)), v: { version: 2, pages, ended: st.ended } }];
    }
  }

  /**
   * 저장해 둔 소스를 되살린다. 예전 형식(version 없음: 소스 전체에 받은 시각 하나만 있고, 페이지를 더 읽을 때마다 새로
   * 찍혀서 실제로 언제 받은 영상인지 알 수 없다)은 버린다. 필요하면 다시 읽는다.
   */
  restoreSources(entries: Iterable<[string, { at: number; v: SavedSource }]>): { kept: number; dropped: number } {
    let kept = 0;
    let dropped = 0;
    const now = this.now();
    for (const [key, e] of entries) {
      const s = e.v as Partial<SavedSource>;
      const [channelId, prefix] = key.split(":") as [string, Prefix];
      if (s.version !== 2 || !Array.isArray(s.pages) || !channelId || !prefix) {
        dropped++;
        continue;
      }
      const st = this.newSource(channelId, prefix);
      for (const p of s.pages) {
        if (now - p.at >= MAX_AGE_MS) break;
        st.pages.push({ ...p, used: 0, videos: p.videos ?? null });
        if (p.videos) {
          this.loaded += p.videos.length;
          for (const v of p.videos) if (!this.shorts.has(v.id)) this.shorts.set(v.id, v.isShort);
        }
      }
      st.ended = !!s.ended && st.pages.length === s.pages.length;
      if (!st.pages.length) continue;
      this.putSource(st);
      kept++;
    }
    this.shrink(null);
    return { kept, dropped };
  }

  *savedDetails(): Generator<[string, { at: number; v: VideoDetails }]> {
    for (const [id, c] of this.details) yield [id, { at: c.at, v: c.d }];
  }

  restoreDetails(entries: Iterable<[string, { at: number; v: VideoDetails }]>) {
    for (const [id, e] of entries) this.details.set(id, { at: e.at, d: e.v });
  }

  /* ---------- 소스 ---------- */

  private newSource(channelId: string, prefix: Prefix): Source {
    return { key: `${channelId}:${prefix}`, channelId, prefix, rss: new Map(), rssShort: false, pages: [], ended: false };
  }

  /** 소스 수 상한(3,000): 넘으면 가장 오래전에 넣은 소스를 버린다. 들고 있던 영상 수도 함께 뺀다. */
  private putSource(st: Source) {
    this.sources.delete(st.key);
    this.sources.set(st.key, st);
    while (this.sources.size > MAX_SOURCES) this.dropSource(this.sources.values().next().value!);
  }

  private dropSource(st: Source) {
    for (const p of st.pages) if (p.videos) this.loaded -= p.videos.length;
    this.sources.delete(st.key);
  }

  /** 페이지 j 부터 뒤를 모두 버린다(받은 지 30일 넘음, 또는 RSS 와 사이가 벌어짐). */
  private truncate(st: Source, j: number) {
    for (const p of st.pages.slice(j)) if (p.videos) this.loaded -= p.videos.length;
    st.pages.length = j;
    st.ended = false;
    st.sorted = undefined;
  }

  /** 받은 지 30일 넘은 첫 페이지부터 버린다. 버렸으면 true. */
  private expire(st: Source, now: number): boolean {
    const j = st.pages.findIndex((p) => now - p.at >= MAX_AGE_MS);
    if (j < 0) return false;
    this.truncate(st, j);
    return true;
  }

  /** 한 시간마다: 쓰지 않는 소스도 30일 규칙을 지키게 하고, 30일 넘은 영상 정보도 지운다. */
  private sweep(now: number) {
    if (now - this.lastSweep < SWEEP_EVERY_MS) return;
    this.lastSweep = now;
    let changed = false;
    for (const st of [...this.sources.values()]) {
      if (this.expire(st, now)) changed = true;
      if (!st.pages.length && !st.rss.size) this.sources.delete(st.key);
    }
    for (const [id, c] of this.details) if (now - c.at >= MAX_AGE_MS) this.details.delete(id);
    if (changed) this.onSourcesChanged();
  }

  private rssOldest(st: Source): string {
    let o = "";
    for (const v of st.rss.values()) if (!o || v.publishedAt < o) o = v.publishedAt;
    return o;
  }

  private async syncRss(id: string, prefixes: Prefix[], force: boolean): Promise<void> {
    // 새로고침은 RSS 만 다시 읽는다. 이미 읽어 둔 플레이리스트 페이지는 바뀌지 않으므로 그대로 둔다.
    const rss = await this.deps.fetchRss(id, force);
    if (!this.shortsRecorded.has(rss)) {
      this.shortsRecorded.add(rss);
      for (const v of rss) setBounded(this.shorts, v.id, v.isShort, MAX_DETAILS);
    }
    for (const p of prefixes) {
      const key = `${id}:${p}`;
      let st = this.sources.get(key);
      if (st?.rssRef === rss) continue;
      // 그사이 RSS 15개보다 많이 올라와서 RSS 와 읽어 둔 목록이 겹치지 않으면 사이가 비므로 처음부터 다시 읽는다.
      if (st?.pages.length && rss.length) {
        const first = st.pages[0].videos;
        const known = (vid: string) => st!.rss.has(vid) || !!first?.some((v) => v.id === vid);
        if (!rss.some((v) => known(v.id))) {
          this.dropSource(st);
          st = undefined;
        }
      }
      if (!st) {
        st = this.newSource(id, p);
        this.putSource(st);
      }
      // RSS 쪽 정보(Shorts 여부, 조회수)가 더 정확하므로 덮어쓴다. 종류가 안 맞는 영상은 페이지를 만들 때 거른다.
      for (const v of rss) st.rss.set(v.id, { ...v, publishedAt: iso(v.publishedAt) });
      if (st.rss.size > RSS_KEEP) {
        const keep = [...st.rss.values()].sort(byNewest).slice(0, RSS_KEEP);
        st.rss = new Map(keep.map((v) => [v.id, v]));
      }
      st.rssRef = rss;
      st.rssShort = rss.length < RSS_MAX;
      st.sorted = undefined;
    }
  }

  /** 들고 있는 영상(RSS + 영상이 있는 페이지)을 최신순으로. 같은 영상은 RSS 쪽이 이긴다. */
  private sortedOf(st: Source): Video[] {
    if (st.sorted) return st.sorted;
    const all = new Map<string, Video>();
    for (const p of st.pages) if (p.videos) for (const v of p.videos) if (!all.has(v.id)) all.set(v.id, v);
    for (const v of st.rss.values()) all.set(v.id, v);
    return (st.sorted = [...all.values()].sort(byNewest));
  }

  /** 커서 아래로 이어서 들고 있는 범위와, 더 읽어야 할 곳. */
  private reach(st: Source, cursor: string | null): Reach {
    if (!st.pages.length) {
      if (st.rssShort) return { edge: "", need: null };
      return { edge: this.rssOldest(st), need: "next" };
    }
    const at = cursor ? cursorAt(cursor) : "";
    let i = at ? st.pages.findIndex((p) => p.oldest < at) : 0;
    if (i < 0) i = st.pages.length;
    let edge = i > 0 ? st.pages[i - 1].oldest : this.rssOldest(st);
    for (let j = i; j < st.pages.length; j++) {
      if (!st.pages[j].videos) return { edge, need: j };
      edge = st.pages[j].oldest;
    }
    if (st.ended) return { edge: "", need: null };
    if (st.pages.length >= this.limits.maxPages) return { edge: "", need: null };
    return { edge, need: "next" };
  }

  /** 같은 소스를 동시에 두 번 읽지 않도록 진행 중인 요청을 공유한다. */
  private extend(key: string, st: Source, need: number | "next", errors: FeedError[]): Promise<void> {
    const k = `${st.key}#${need}`;
    const running = this.extending.get(k);
    if (running) return running;
    const promise = this.extendOnce(key, st, need, errors).finally(() => this.extending.delete(k));
    this.extending.set(k, promise);
    return promise;
  }

  private async extendOnce(key: string, st: Source, need: number | "next", errors: FeedError[]): Promise<void> {
    const at = this.now();
    const token = need === "next" ? st.pages.at(-1)?.next : st.pages[need]?.token;
    if (need === "next" && st.pages.length && !token) {
      st.ended = true;
      return;
    }
    try {
      const page = await this.deps.fetchUploads(key, st.channelId, st.prefix, token);
      const videos = page.videos.map((v) => ({ ...v, publishedAt: iso(v.publishedAt) })).sort(byNewest);
      for (const v of videos) if (!this.shorts.has(v.id)) setBounded(this.shorts, v.id, st.prefix === "UUSH", MAX_DETAILS);
      // 그사이 소스가 바뀌었으면(30일 정리, RSS 사이 벌어짐, 다른 요청이 먼저 채움) 이 결과는 버린다.
      if (this.sources.get(st.key) !== st) return;
      if (need === "next" ? st.pages.at(-1)?.next !== token : st.pages[need]?.token !== token || !!st.pages[need].videos) return;
      const prev = need === "next" ? st.pages.at(-1) : st.pages[need];
      const fresh: Page = {
        token,
        next: page.nextPageToken,
        newest: videos[0]?.publishedAt ?? prev?.oldest ?? "",
        oldest: videos.at(-1)?.publishedAt ?? prev?.oldest ?? "",
        at,
        used: ++this.useClock,
        videos,
      };
      if (need === "next") {
        st.pages.push(fresh);
        st.ended = !page.nextPageToken;
      } else {
        st.pages[need] = fresh;
        // 다시 읽었더니 다음 토큰이 달라졌으면(그사이 영상이 올라오거나 지워져 자리가 밀림) 뒤쪽 자리는 믿을 수 없다.
        if (st.pages[need + 1] && st.pages[need + 1].token !== page.nextPageToken) this.truncate(st, need + 1);
        if (need === st.pages.length - 1) st.ended = !page.nextPageToken;
      }
      this.loaded += videos.length;
      st.sorted = undefined;
      this.shrink(st);
      this.onSourcesChanged();
    } catch (e) {
      // 해당 종류 영상이 하나도 없는 채널의 플레이리스트는 404. 읽을 수 없으면 읽은 데까지만 보여 준다(예전과 같다).
      if (need !== "next") this.truncate(st, need);
      st.ended = true;
      if (!/ 404:/.test((e as Error).message)) {
        errors.push({ channelId: st.channelId, message: `이전 영상 조회 실패: ${(e as Error).message}`, quota: this.deps.isQuota(e) });
      }
    }
  }

  /** 영상 수 상한: 소스 하나와 전체 합계를 넘으면 가장 오래 안 쓴 페이지의 영상부터 내려놓는다(자리는 남긴다). */
  private shrink(st: Source | null) {
    const unload = (p: Page, s: Source) => {
      this.loaded -= p.videos!.length;
      p.videos = null;
      s.sorted = undefined;
    };
    if (st) {
      let n = st.pages.reduce((a, p) => a + (p.videos?.length ?? 0), 0);
      if (n > this.limits.perSource) {
        // 앞쪽 몇 페이지(대부분의 사람이 보는 최근 영상)는 마지막에 내려놓는다.
        const head = Math.min(HEAD_PAGES, Math.floor(this.limits.perSource / 100));
        const rank = (p: Page) => (st.pages.indexOf(p) < head ? 1 : 0);
        const lru = st.pages.filter((p) => p.videos).sort((a, b) => rank(a) - rank(b) || a.used - b.used);
        for (const p of lru) {
          if (n <= this.limits.perSource) break;
          n -= p.videos!.length;
          unload(p, st);
        }
      }
    }
    if (this.loaded > this.limits.total) {
      const all: [Page, Source][] = [];
      for (const s of this.sources.values()) for (const p of s.pages) if (p.videos) all.push([p, s]);
      all.sort((a, b) => a[0].used - b[0].used);
      // 한 번에 10% 더 내려놓아 매번 전체를 정렬하지 않게 한다.
      const target = Math.floor(this.limits.total * 0.9);
      for (const [p, s] of all) {
        if (this.loaded <= target) break;
        unload(p, s);
      }
    }
  }

  /* ---------- 영상 정보 ---------- */

  async ensureDetails(key: string, videos: Video[], errors: FeedError[], usage: { details: number }): Promise<void> {
    const now = this.now();
    const missing = videos.filter((v) => {
      const c = this.details.get(v.id);
      return !c || now - c.at > detailTtlMs(v.publishedAt, c.d, now);
    });
    if (missing.length) {
      usage.details += Math.ceil(missing.length / 50);
      try {
        const details = await this.deps.fetchDetails(key, missing.map((v) => v.id));
        for (const [id, d] of details) setBounded(this.details, id, { at: now, d }, MAX_DETAILS);
        this.onDetailsChanged();
      } catch (e) {
        errors.push({ channelId: "*", message: `영상 상세 조회 실패: ${(e as Error).message}`, quota: this.deps.isQuota(e) });
      }
    }
    for (const v of videos) {
      v.isShort = this.shorts.get(v.id) ?? v.isShort;
      const d = this.details.get(v.id)?.d;
      if (!d) continue;
      v.durationSec = d.durationSec;
      // RSS 의 조회수가 있으면 그쪽이 더 최근 값이다(10분 캐시). 이전 영상은 RSS 에 없으므로 영상 정보의 값을 쓴다.
      v.views = v.views ?? d.views;
      v.likes = d.likes;
      v.isLive = d.isLive;
      v.isLiveContent = d.liveContent;
    }
  }

  /* ---------- 한 페이지 ---------- */

  async getPage(key: string, channelIds: string[], q: FeedQuery): Promise<FeedPage> {
    const errors: FeedError[] = [];
    const limit = Math.min(Math.max(q.limit ?? PAGE_SIZE, 1), 60);
    const cursor = q.cursor || null;
    const prefixes = prefixesFor(q.kind);
    const now = this.now();
    this.sweep(now);

    let next = 0;
    await Promise.all(
      Array.from({ length: Math.min(8, channelIds.length) }, async () => {
        while (next < channelIds.length) {
          const id = channelIds[next++];
          try {
            await this.syncRss(id, prefixes, q.force);
          } catch (e) {
            errors.push({ channelId: id, message: (e as Error).message, quota: this.deps.isQuota(e) });
          }
        }
      }),
    );

    let calls = 0;
    const usage = { uploads: 0, details: 0 };
    const t0 = now;
    for (;;) {
      const live: { st: Source; r: Reach }[] = [];
      for (const id of channelIds) {
        for (const p of prefixes) {
          const st = this.sources.get(`${id}:${p}`);
          if (!st) continue;
          if (this.expire(st, this.now())) this.onSourcesChanged();
          live.push({ st, r: this.reach(st, cursor) });
        }
      }
      // 더 읽을 게 남은 소스 중 커서 아래로 가장 조금 들고 있는 시각. 이보다 새 영상만 순서가 확정된다.
      const open = live.filter((s) => s.r.need !== null);
      const frontier = open.reduce((m, s) => (s.r.edge > m ? s.r.edge : m), "");
      // 이번 요청이 쓰는 페이지(커서와 frontier 사이)는 방금 쓴 것으로 표시해, 더 읽다가 내려놓이지 않게 한다.
      const hi = cursor ? cursorAt(cursor) : "\uffff";
      for (const { st } of live) {
        for (const pg of st.pages) if (pg.videos && pg.oldest <= hi && pg.newest >= frontier) pg.used = ++this.useClock;
      }

      const candidates = newestFirst(
        live.map((s) => this.sortedOf(s.st)),
        cursor,
        frontier,
      );

      const page: Video[] = [];
      while (page.length < limit) {
        // for...of 에서 break 하면 생성기가 닫히므로 next() 로 50개씩 꺼낸다.
        const chunk: Video[] = [];
        for (let r = candidates.next(); !r.done; r = candidates.next()) {
          chunk.push(r.value);
          if (chunk.length === 50) break;
        }
        if (!chunk.length) break;
        await this.ensureDetails(key, chunk, errors, usage);
        for (const v of chunk) {
          if (!matches(v, q.kind)) continue;
          page.push(v);
          if (page.length === limit) break;
        }
      }

      const done = !open.length;
      if (page.length === limit || done || calls >= MAX_UPLOAD_CALLS_PER_REQUEST) {
        const last = page.at(-1);
        usage.uploads = calls;
        this.deps.log?.(
          `[feed] channels=${channelIds.length} kind=${q.kind} ` +
            `cursor=${cursor ? cursor.slice(0, 10) : "-"} videos=${page.length} last=${last?.publishedAt.slice(0, 10) ?? "-"} ` +
            `quota=playlistItems:${usage.uploads}+videos:${usage.details} held=${this.loaded} ${this.now() - t0}ms`,
        );
        return {
          videos: page,
          // 상한에 걸려 멈췄으면 같은 커서로 다시 부르면 이어서 읽는다.
          nextCursor: last ? cursorOf(last) : cursor,
          hasMore: !(done && page.length < limit),
          errors,
        };
      }

      // frontier 를 정하는 소스(커서 아래로 가장 조금 들고 있는 소스)부터 더 읽는다.
      const targets = open.sort((a, b) => b.r.edge.localeCompare(a.r.edge)).slice(0, Math.min(EXTEND_PARALLEL, MAX_UPLOAD_CALLS_PER_REQUEST - calls));
      calls += targets.length;
      await Promise.all(targets.map((s) => this.extend(key, s.st, s.r.need!, errors)));
    }
  }
}
