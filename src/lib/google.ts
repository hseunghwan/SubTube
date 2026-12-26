import path from "path";
import { config, redirectUri } from "./config";
import { persistEntries, readEntries } from "./diskCache";
import { addRequestUnits } from "./opsLog";
import { QuotaMeter, type QuotaDay } from "./quota";
import { loadStore, updateStore, type StoreKey, type Tokens } from "./store";
import type { Channel, Video } from "./types";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/youtube/v3";
/**
 * youtube.force-ssl: 구독·영상 읽기에 더해 고정 댓글(commentThreads.list 는 readonly 를 거부),
 * 사용자가 누른 좋아요/싫어요(videos.rate), 재생목록 저장(playlists·playlistItems)을 모두 덮는 가장 좁은 범위.
 * Google 분류는 '민감한 범위'(제한 아님).
 */
export const WRITE_SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl";
export const SCOPE = `openid email ${WRITE_SCOPE}`;

/** 쓰기 범위가 없는 예전 토큰으로 쓰기/댓글 API 를 부른 경우 → 다시 동의 받아야 한다. */
export class ScopeError extends Error {
  constructor() {
    super("Google에서 YouTube 접근을 허용해 주세요.");
  }
}

export function hasWriteScope(t?: Tokens): boolean {
  return !!t?.scope?.split(" ").includes(WRITE_SCOPE);
}

export class NotLoggedInError extends Error {
  constructor() {
    super("Google 계정으로 다시 로그인해 주세요.");
  }
}

export function buildAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPE,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `${AUTH_URL}?${params}`;
}

type TokenResponse = {
  access_token: string;
  id_token?: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
  error?: string;
  error_description?: string;
};

const TOKEN_TIMEOUT_MS = 15_000;

class TokenError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
  ) {
    super(message);
  }
}

async function postToken(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      ...body,
    }),
    signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
  });
  const json = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok) throw new TokenError(res.status, json.error, `토큰 요청 실패(${res.status}): ${json.error} ${json.error_description ?? ""}`);
  return json;
}

export type GoogleIdentity = { sub: string; email: string; emailVerified: boolean };

/** 인가 코드를 토큰으로 바꾸고 id_token 에서 계정 정보를 읽는다. 저장은 호출한 쪽이 허용 여부를 확인한 뒤에 한다. */
export async function exchangeCode(code: string): Promise<{ identity: GoogleIdentity; tokens: Tokens }> {
  const t = await postToken({ code, grant_type: "authorization_code", redirect_uri: redirectUri });
  if (!t.id_token) throw new Error("id_token 이 없습니다(openid email 범위 확인)");
  // 토큰 엔드포인트에서 TLS 로 직접 받은 id_token 이라 서명 검증 없이 payload 를 읽어도 된다(OIDC Core 3.1.3.7).
  const claims = JSON.parse(Buffer.from(t.id_token.split(".")[1], "base64url").toString()) as {
    sub: string;
    email?: string;
    email_verified?: boolean;
    aud: string;
  };
  if (claims.aud !== config.clientId) throw new Error("id_token aud 불일치");
  return {
    identity: { sub: claims.sub, email: claims.email ?? "", emailVerified: claims.email_verified === true },
    tokens: {
      accessToken: t.access_token,
      refreshToken: t.refresh_token,
      expiresAt: Date.now() + t.expires_in * 1000,
      scope: t.scope,
    },
  };
}

export async function revokeToken(token: string): Promise<void> {
  await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: "POST" }).catch(
    () => undefined,
  );
}

async function getAccessToken(key: StoreKey, forceRefresh = false): Promise<string> {
  const { tokens, authLostAt } = await loadStore(key);
  if (!tokens || authLostAt) throw new NotLoggedInError();
  if (!forceRefresh && tokens.expiresAt - 60_000 > Date.now()) return tokens.accessToken;
  const r = await refreshTokens(key, tokens);
  if (r === "rejected") throw new NotLoggedInError();
  return r.accessToken;
}

/**
 * 리프레시 토큰으로 새 액세스 토큰을 받아 저장한다. Google 이 400 invalid_grant 로 거절하면 "rejected".
 * invalid_grant 는 철회 말고도 6개월 미사용, 토큰 100개 초과, 기간 제한 승인 만료, 테스트 모드 앱의 7일 만료 등으로도 나온다
 * (https://developers.google.com/identity/protocols/oauth2 의 "Refresh token expiration"). 그래서 여기서는 거절된 시각만
 * 적고, 삭제는 유예와 재확인을 거쳐 lib/accountSweep.ts 가 한다. 네트워크 오류·시간 초과·5xx·다른 오류 코드는 그대로 던진다.
 */
async function refreshTokens(key: StoreKey, tokens: Tokens): Promise<Tokens | "rejected"> {
  let t: TokenResponse | null = null;
  if (tokens.refreshToken) {
    try {
      t = await postToken({ refresh_token: tokens.refreshToken, grant_type: "refresh_token" });
    } catch (e) {
      if (!(e instanceof TokenError && e.status === 400 && e.code === "invalid_grant")) throw e;
    }
  }
  if (!t) {
    // 확인하는 사이 다시 로그인했으면(토큰이 바뀌었으면) 새 토큰에는 표시하지 않는다.
    await updateStore(key, (d) => {
      if (d.tokens?.refreshToken === tokens.refreshToken) d.authLostAt ??= Date.now();
    });
    return "rejected";
  }
  const next: Tokens = {
    accessToken: t.access_token,
    refreshToken: t.refresh_token ?? tokens.refreshToken,
    expiresAt: Date.now() + t.expires_in * 1000,
    scope: t.scope ?? tokens.scope,
  };
  await updateStore(key, (d) => {
    if (d.tokens?.refreshToken !== tokens.refreshToken) return;
    d.tokens = next;
    delete d.authLostAt;
  });
  return next;
}

/**
 * 이 계정의 승인이 아직 유효한지 Google 에 묻는다(할당량을 쓰지 않는다). 토큰이 아예 없는 계정(예전 버전이 invalid_grant 때
 * 토큰만 지운 파일)은 확인할 방법이 없으므로 거절된 것으로 본다. 확인하지 못했으면(네트워크 등) 던진다.
 */
export async function checkAuthorization(key: StoreKey, tokens?: Tokens): Promise<"ok" | "rejected"> {
  if (tokens) return (await refreshTokens(key, tokens)) === "rejected" ? "rejected" : "ok";
  await updateStore(key, (d) => {
    if (!d.tokens) d.authLostAt ??= Date.now();
  });
  return "rejected";
}

/** YouTube Data API 일일 할당량을 다 썼다. 화면에서 일반 오류와 따로 안내한다. */
export class QuotaError extends Error {
  constructor() {
    super("YouTube API 일일 할당량 초과");
  }
}

export class YouTubeApiError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
    message: string,
  ) {
    super(message);
  }
}

/** YouTube 채널을 만든 적이 없는 계정. 재생목록은 채널에 속하므로 읽을 것도, 저장할 곳도 없다. */
export class NoChannelError extends Error {
  constructor() {
    super("영상을 저장하거나 재생목록을 만들려면 YouTube 채널이 필요해요.");
  }
}

/** 내 재생목록 API 의 404 channelNotFound 만 NoChannelError 로 바꾼다. 다른 오류는 그대로 던진다. */
function rethrowNoChannel(e: unknown): never {
  if (e instanceof YouTubeApiError && e.status === 404 && e.reason === "channelNotFound") throw new NoChannelError();
  throw e;
}

type ApiErrorBody = { error?: { message?: string; errors?: { reason?: string }[] } };

function parseError(pathname: string, status: number, body: ApiErrorBody): never {
  if (status === 403) {
    const text = JSON.stringify(body);
    if (/"reason":"(quotaExceeded|dailyLimitExceeded)"/.test(text)) throw new QuotaError();
    if (/insufficient(Permissions| authentication scopes)|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(text)) throw new ScopeError();
    throw new Error(`YouTube API ${pathname} 403: ${text}`);
  }
  throw new YouTubeApiError(status, body.error?.errors?.[0]?.reason ?? "", `YouTube API ${pathname} ${status}: ${body.error?.message ?? ""}`);
}

/** 공개 데이터 읽기용 서버 API 키(SUBTUBE_YOUTUBE_API_KEY). 키가 거절되면(IP 제한, 무효 등) 10분 동안 사용자 토큰으로 읽는다. */
const API_KEY = process.env.SUBTUBE_YOUTUBE_API_KEY?.trim() ?? "";
const KEY_REJECTED = new Set([
  "ACCESS_DENIED",
  "API_KEY_INVALID",
  "API_KEY_EXPIRED",
  "API_KEY_IP_ADDRESS_BLOCKED",
  "API_KEY_HTTP_REFERRER_BLOCKED",
  "API_KEY_ANDROID_APP_BLOCKED",
  "API_KEY_IOS_APP_BLOCKED",
  "API_KEY_SERVICE_BLOCKED",
  "SERVICE_DISABLED",
]);
let keyOffUntil = 0;

const QUOTA_DIR = path.join(config.dataDir, "cache");
export const quotaMeter = new QuotaMeter([...readEntries<QuotaDay>(QUOTA_DIR, "quota").values()].map((e) => e.v).at(-1));
const quotaChanged = persistEntries<QuotaDay>(QUOTA_DIR, "quota", 30, function* () {
  const d = quotaMeter.today();
  yield [d.day, { at: Date.now(), v: d }];
});

/**
 * YouTube Data API 호출의 유일한 통로. 할당량을 세고, 오류를 도메인 오류로 바꾼다.
 * access: "public" 은 누구나 볼 수 있는 데이터(업로드 목록, 영상 정보, 채널, 고정 댓글)라 서버 API 키로 읽고,
 * 키가 없거나 거절되면 그 사용자의 토큰으로 읽는다. 결과는 같고 할당량도 같은 프로젝트에서 빠진다.
 */
async function api<T>(
  key: StoreKey,
  pathname: string,
  params: Record<string, string>,
  init?: { method: "POST" | "DELETE"; body?: unknown },
  access: "user" | "public" = "user",
): Promise<T> {
  const url = `${API}/${pathname}?${new URLSearchParams(params)}`;
  const method = init?.method ?? "GET";
  const call = (token: string) => {
    addRequestUnits(quotaMeter.add(method, pathname));
    quotaChanged();
    return fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
  };
  if (access === "public" && API_KEY && Date.now() >= keyOffUntil) {
    const res = await fetch(`${url}&key=${encodeURIComponent(API_KEY)}`, { cache: "no-store" });
    const body = res.ok ? null : ((await res.json().catch(() => ({}))) as ApiErrorBody & { error?: { details?: { reason?: string }[] } });
    // 키가 거절된 호출은 할당량을 쓰지 않으므로 세지 않는다.
    const rejected = !!body?.error?.details?.some((d) => KEY_REJECTED.has(d.reason ?? ""));
    if (!rejected) {
      addRequestUnits(quotaMeter.add(method, pathname));
      quotaChanged();
    }
    if (res.ok) return (await res.json()) as T;
    if (!rejected) return parseError(pathname, res.status, body!);
    console.warn(`[youtube] API 키가 거절되어 10분 동안 사용자 토큰으로 읽습니다 (${res.status} ${body?.error?.details?.map((d) => d.reason).join(",")})`);
    keyOffUntil = Date.now() + 10 * 60 * 1000;
  }
  let res = await call(await getAccessToken(key));
  // 만료 전이라도 access token 이 거부되면 refresh token 으로 한 번 갱신해서 다시 시도한다.
  // refresh 자체가 invalid_grant 면 getAccessToken 이 거절된 시각을 적고 NotLoggedInError 를 던진다.
  if (res.status === 401) res = await call(await getAccessToken(key, true));
  if (res.status === 401) throw new NotLoggedInError();
  if (!res.ok) return parseError(pathname, res.status, await res.json().catch(() => ({})));
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

type Thumbs = Record<string, { url: string } | undefined>;

type SubscriptionsPage = {
  nextPageToken?: string;
  items: {
    snippet: { title: string; resourceId: { channelId: string }; thumbnails: Thumbs };
  }[];
};

/** subscriptions.list mine=true 를 끝까지 페이지네이션 (페이지당 1 unit). */
export async function fetchSubscriptions(key: StoreKey): Promise<Channel[]> {
  const out: Channel[] = [];
  let pageToken: string | undefined;
  do {
    const page: SubscriptionsPage = await api(key, "subscriptions", {
      part: "snippet",
      mine: "true",
      maxResults: "50",
      order: "alphabetical",
      ...(pageToken ? { pageToken } : {}),
    });
    for (const it of page.items) {
      const th = it.snippet.thumbnails;
      out.push({
        id: it.snippet.resourceId.channelId,
        title: it.snippet.title,
        thumbnail: (th.medium ?? th.default ?? th.high)?.url ?? "",
      });
    }
    pageToken = page.nextPageToken;
  } while (pageToken);
  return out;
}

export type VideoDetails = {
  durationSec?: number;
  views?: number;
  likes?: number;
  /** 지금 방송 중이거나 예정된 라이브 */
  isLive: boolean;
  /** 라이브로 방송했거나 방송 중·예정(liveStreamingDetails 가 있음) */
  liveContent: boolean;
};

type VideosPage = {
  items: {
    id: string;
    contentDetails?: { duration?: string };
    statistics?: { viewCount?: string; likeCount?: string };
    snippet?: { liveBroadcastContent?: string };
    liveStreamingDetails?: { actualStartTime?: string; scheduledStartTime?: string };
  }[];
};

/** videos.list 로 길이/조회수를 50개씩 일괄 조회 (호출당 1 unit). */
export async function fetchVideoDetails(key: StoreKey, ids: string[]): Promise<Map<string, VideoDetails>> {
  const out = new Map<string, VideoDetails>();
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const page: VideosPage = await api(
      key,
      "videos",
      {
        part: "contentDetails,statistics,snippet,liveStreamingDetails",
        id: chunk.join(","),
        maxResults: "50",
        fields:
          "items(id,contentDetails/duration,statistics(viewCount,likeCount),snippet/liveBroadcastContent," +
          "liveStreamingDetails(actualStartTime,scheduledStartTime))",
      },
      undefined,
      "public",
    );
    for (const v of page.items) {
      const isLive = v.snippet?.liveBroadcastContent === "live" || v.snippet?.liveBroadcastContent === "upcoming";
      out.set(v.id, {
        durationSec: parseIsoDuration(v.contentDetails?.duration),
        views: v.statistics?.viewCount ? Number(v.statistics.viewCount) : undefined,
        likes: v.statistics?.likeCount ? Number(v.statistics.likeCount) : undefined,
        isLive,
        liveContent: isLive || !!v.liveStreamingDetails,
      });
    }
  }
  return out;
}

/** 영상을 올린 채널(videos.list 1 unit). 없거나 비공개인 영상이면 null(사용자 토큰으로 읽으면 자기 비공개 영상도 보이므로 거른다). */
export async function fetchVideoChannel(key: StoreKey, id: string): Promise<{ id: string; title: string } | null> {
  const page = await api<{ items?: { snippet: { channelId: string; channelTitle: string }; status?: { privacyStatus?: string } }[] }>(
    key,
    "videos",
    { part: "snippet,status", id, fields: "items(snippet(channelId,channelTitle),status/privacyStatus)" },
    undefined,
    "public",
  );
  const v = page.items?.[0];
  return v && v.status?.privacyStatus !== "private" ? { id: v.snippet.channelId, title: v.snippet.channelTitle } : null;
}

export function parseIsoDuration(iso?: string): number | undefined {
  if (!iso) return undefined;
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!m) return undefined;
  const [, d, h, min, s] = m.map((x) => Number(x ?? 0));
  return d * 86400 + h * 3600 + min * 60 + s;
}

type ChannelsPage = { items?: { id: string; snippet: { title: string; thumbnails: Thumbs } }[] };

/**
 * 사용자가 입력한 채널 ID / 채널 URL / @handle 을 channels.list 로 확인한다(호출당 1 unit).
 * 형식이 틀리면 Error("bad_input"), 채널이 없으면 null.
 */
export async function resolveChannel(key: StoreKey, input: string): Promise<Channel | null> {
  const query = parseChannelInput(input);
  if (!query) throw new Error("bad_input");
  const page: ChannelsPage = await api(
    key,
    "channels",
    { part: "snippet", ...query, fields: "items(id,snippet/title,snippet/thumbnails)" },
    undefined,
    "public",
  );
  const it = page.items?.[0];
  if (!it) return null;
  const th = it.snippet.thumbnails;
  return { id: it.id, title: it.snippet.title, thumbnail: (th.medium ?? th.default ?? th.high)?.url ?? "" };
}

const CHANNEL_ID = /^UC[\w-]{22}$/;
const HANDLE = /^@?([\w.\-·\p{L}\p{N}]{3,100})$/u;

export function parseChannelInput(raw: string): { id: string } | { forHandle: string } | null {
  const s = raw.trim();
  if (!s || s.length > 300) return null;
  if (CHANNEL_ID.test(s)) return { id: s };
  let path = s;
  if (/^(https?:\/\/)?([\w-]+\.)?youtube\.com\//i.test(s)) {
    try {
      path = decodeURIComponent(new URL(/^https?:/i.test(s) ? s : `https://${s}`).pathname);
    } catch {
      return null;
    }
    const seg = path.split("/").filter(Boolean);
    if (seg[0] === "channel" && seg[1] && CHANNEL_ID.test(seg[1])) return { id: seg[1] };
    if (!seg[0]?.startsWith("@")) return null;
    path = seg[0];
  } else if (!s.startsWith("@")) {
    return null;
  }
  const m = path.match(HANDLE);
  return m ? { forHandle: `@${m[1]}` } : null;
}

type PlaylistItemsPage = {
  nextPageToken?: string;
  items: {
    snippet: { title: string; description?: string; channelTitle?: string; videoOwnerChannelTitle?: string };
    contentDetails: { videoId: string; videoPublishedAt?: string };
  }[];
};

export type UploadsPage = { videos: Video[]; nextPageToken?: string };
/** UU: 전체, UULF: 일반 영상(Shorts·라이브 제외), UUSH: Shorts, UULV: 라이브 */
export type UploadsPrefix = "UU" | "UULF" | "UUSH" | "UULV";

/**
 * 채널 uploads 플레이리스트(UU…)를 최신순으로 50개씩 읽는다(호출당 1 unit).
 * RSS(최근 15개)보다 오래된 영상을 무한 스크롤에서 이어 붙일 때만 쓴다.
 */
export async function fetchUploadsPage(
  key: StoreKey,
  channelId: string,
  prefix: UploadsPrefix,
  pageToken?: string,
): Promise<UploadsPage> {
  const page: PlaylistItemsPage = await api(
    key,
    "playlistItems",
    {
      part: "snippet,contentDetails",
      playlistId: `${prefix}${channelId.slice(2)}`,
      maxResults: "50",
      fields:
        "nextPageToken,items(snippet(title,description,channelTitle,videoOwnerChannelTitle),contentDetails(videoId,videoPublishedAt))",
      ...(pageToken ? { pageToken } : {}),
    },
    undefined,
    "public",
  );
  const videos: Video[] = [];
  for (const it of page.items) {
    const id = it.contentDetails.videoId;
    const publishedAt = it.contentDetails.videoPublishedAt;
    // 비공개·삭제된 영상은 게시 시각이 없다.
    if (!id || !publishedAt) continue;
    videos.push({
      id,
      channelId,
      channelTitle: it.snippet.videoOwnerChannelTitle ?? it.snippet.channelTitle ?? "",
      title: it.snippet.title,
      publishedAt,
      thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
      isShort: false,
      description: (it.snippet.description ?? "").slice(0, 5000),
    });
  }
  return { videos, nextPageToken: page.nextPageToken };
}

/** 내 YouTube 채널 썸네일(youtube.readonly 로 가능, 1 unit). 채널이 없는 계정이면 "". */
export async function fetchMyPicture(key: StoreKey): Promise<string> {
  const page: ChannelsPage = await api(key, "channels", {
    part: "snippet",
    mine: "true",
    fields: "items(id,snippet/title,snippet/thumbnails)",
  });
  const th = page.items?.[0]?.snippet.thumbnails;
  return (th?.default ?? th?.medium ?? th?.high)?.url ?? "";
}


/* ---------- 좋아요 · 재생목록 · 고정 댓글 (youtube.force-ssl) ---------- */

export type Rating = "like" | "dislike" | "none";

/** 내 평가와 좋아요 수. getRating 1 unit + videos.list 1 unit. */
export async function fetchRating(key: StoreKey, id: string): Promise<{ rating: Rating; likeCount?: number }> {
  const [r, v] = await Promise.all([
    api<{ items: { rating: Rating }[] }>(key, "videos/getRating", { id }),
    api<{ items: { statistics?: { likeCount?: string } }[] }>(
      key,
      "videos",
      { part: "statistics", id, fields: "items(statistics/likeCount)" },
      undefined,
      "public",
    ),
  ]);
  const lc = v.items[0]?.statistics?.likeCount;
  return { rating: r.items[0]?.rating ?? "none", likeCount: lc !== undefined ? Number(lc) : undefined };
}

/** 사용자가 누른 평가만 남긴다(videos.rate, 50 units). */
export async function rateVideo(key: StoreKey, id: string, rating: Rating): Promise<void> {
  await api(key, "videos/rate", { id, rating }, { method: "POST" });
}

export type Playlist = { id: string; title: string; privacy: string; count: number };

/** 채널이 없는 계정이면 NoChannelError. */
export async function fetchMyPlaylists(key: StoreKey): Promise<Playlist[]> {
  const out: Playlist[] = [];
  let pageToken: string | undefined;
  do {
    const page = await api<{
      nextPageToken?: string;
      items: { id: string; snippet: { title: string }; status?: { privacyStatus?: string }; contentDetails?: { itemCount?: number } }[];
    }>(key, "playlists", {
      part: "snippet,status,contentDetails",
      mine: "true",
      maxResults: "50",
      fields: "nextPageToken,items(id,snippet/title,status/privacyStatus,contentDetails/itemCount)",
      ...(pageToken ? { pageToken } : {}),
    }).catch(rethrowNoChannel);
    for (const p of page.items) {
      out.push({ id: p.id, title: p.snippet.title, privacy: p.status?.privacyStatus ?? "private", count: p.contentDetails?.itemCount ?? 0 });
    }
    pageToken = page.nextPageToken;
  } while (pageToken && out.length < 200);
  return out;
}

/** 재생목록에 이 영상이 있으면 그 항목 ID(1 unit). */
export async function findPlaylistItem(key: StoreKey, playlistId: string, videoId: string): Promise<string | null> {
  let page: { items: { id: string }[] };
  try {
    page = await api(key, "playlistItems", {
    part: "id",
    playlistId,
    videoId,
    maxResults: "1",
    fields: "items(id)",
    });
  } catch (e) {
    // 방금 만든 재생목록은 잠깐 동안 playlistNotFound 로 보인다(최종 일관성) → 아직 비어 있는 것으로 본다.
    if (e instanceof YouTubeApiError && e.status === 404) return null;
    throw e;
  }
  return page.items[0]?.id ?? null;
}

export async function addToPlaylist(key: StoreKey, playlistId: string, videoId: string): Promise<string> {
  // 방금 만든 재생목록이면 잠깐 404 가 날 수 있어 짧게 다시 시도한다.
  for (let i = 0; ; i++) {
    try {
      return await insertPlaylistItem(key, playlistId, videoId);
    } catch (e) {
      if (!(e instanceof YouTubeApiError && e.status === 404) || i >= 3) throw e;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
}

async function insertPlaylistItem(key: StoreKey, playlistId: string, videoId: string): Promise<string> {
  const r = await api<{ id: string }>(
    key,
    "playlistItems",
    { part: "snippet" },
    { method: "POST", body: { snippet: { playlistId, resourceId: { kind: "youtube#video", videoId } } } },
  ).catch(rethrowNoChannel);
  return r.id;
}

export async function removePlaylistItem(key: StoreKey, itemId: string): Promise<void> {
  await api(key, "playlistItems", { id: itemId }, { method: "DELETE" });
}

export async function createPlaylist(key: StoreKey, title: string, privacy: "private" | "unlisted" | "public"): Promise<Playlist> {
  const r = await api<{ id: string; snippet: { title: string }; status: { privacyStatus: string } }>(
    key,
    "playlists",
    { part: "snippet,status" },
    { method: "POST", body: { snippet: { title }, status: { privacyStatus: privacy } } },
  ).catch(rethrowNoChannel);
  return { id: r.id, title: r.snippet.title, privacy: r.status.privacyStatus, count: 0 };
}

export type PinnedComment = {
  author: string;
  authorAvatar: string;
  authorUrl?: string;
  text: string;
  likeCount: number;
  publishedAt: string;
  replyCount: number;
};

/**
 * 채널 주인이 고정한 댓글. Data API 에는 고정 여부 필드가 없어서, 관련성순 첫 댓글의 작성자가 영상 채널이면
 * 고정 댓글로 본다(실제 30개 영상 대조에서 있음/없음·같은 댓글 모두 30/30 일치). 1 unit.
 */
export async function fetchPinnedComment(key: StoreKey, videoId: string, channelId: string): Promise<PinnedComment | null> {
  let page: {
    items?: {
      snippet: {
        totalReplyCount?: number;
        topLevelComment: {
          snippet: {
            authorDisplayName: string;
            authorProfileImageUrl?: string;
            authorChannelUrl?: string;
            authorChannelId?: { value?: string };
            textOriginal?: string;
            textDisplay?: string;
            likeCount?: number;
            publishedAt: string;
          };
        };
      };
    }[];
  };
  try {
    page = await api(
      key,
      "commentThreads",
      { part: "snippet", videoId, order: "relevance", maxResults: "1", textFormat: "plainText" },
      undefined,
      "public",
    );
  } catch (e) {
    // 댓글을 막아 둔 영상은 403 commentsDisabled
    if (e instanceof YouTubeApiError && (e.reason === "commentsDisabled" || e.status === 404)) return null;
    throw e;
  }
  const t = page.items?.[0];
  const c = t?.snippet.topLevelComment.snippet;
  if (!t || !c || c.authorChannelId?.value !== channelId) return null;
  return {
    author: c.authorDisplayName,
    authorAvatar: c.authorProfileImageUrl ?? "",
    authorUrl: c.authorChannelUrl,
    text: c.textOriginal ?? c.textDisplay ?? "",
    likeCount: c.likeCount ?? 0,
    publishedAt: c.publishedAt,
    replyCount: t.snippet.totalReplyCount ?? 0,
  };
}

export function mapPrivacy(v: unknown): "private" | "unlisted" | "public" {
  return v === "public" || v === "unlisted" ? v : "private";
}
