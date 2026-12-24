import { NoChannelError, createPlaylist, fetchMyPlaylists, findPlaylistItem, type Playlist } from "./google";
import { loadStore, updateStore, type StoreKey } from "./store";

export const VIDEO_ID = /^[\w-]{11}$/;
export const PLAYLIST_ID = /^[\w-]{2,64}$/;
export const CHANNEL_ID = /^UC[\w-]{22}$/;

/** YouTube '나중에 볼 동영상'(WL)은 API 가 추가를 막는다(playlistOperationUnsupported). 대신 쓰는 내 비공개 재생목록 이름. */
export const WATCH_LATER_TITLE = "나중에 볼";

const playlistCache = new Map<StoreKey, { at: number; items: Playlist[] }>();
const PLAYLIST_TTL_MS = 10 * 60 * 1000;

const playlistInFlight = new Map<StoreKey, Promise<Playlist[]>>();

/** 마지막 재생목록 조회에서 채널이 없다고 나온 사용자와 그 시각. 답을 캐시하는 것이 아니라 만들기 전에 다시 확인할지만 정한다. */
const noChannel = new Map<StoreKey, number>();

/** 내 재생목록(10분 캐시). 채널이 없으면 NoChannelError 이고, 채널을 만들면 바로 보이도록 이 결과는 캐시하지 않는다. 저장 창이 목록과 '나중에 볼'을 동시에 찾을 때 같은 조회를 두 번 하지 않도록 진행 중인 요청을 함께 쓴다. */
export async function myPlaylists(key: StoreKey, force = false): Promise<Playlist[]> {
  const hit = playlistCache.get(key);
  if (!force && hit && Date.now() - hit.at < PLAYLIST_TTL_MS) return hit.items;
  const running = playlistInFlight.get(key);
  if (running) return running;
  const p = fetchMyPlaylists(key)
    .then((items) => {
      playlistCache.set(key, { at: Date.now(), items });
      noChannel.delete(key);
      return items;
    })
    .catch((e) => {
      if (e instanceof NoChannelError) noChannel.set(key, Date.now());
      throw e;
    })
    .finally(() => playlistInFlight.delete(key));
  playlistInFlight.set(key, p);
  return p;
}

function forgetPlaylists(key: StoreKey) {
  playlistCache.delete(key);
}

/**
 * 새 재생목록 만들기. 채널이 없던 사용자면 목록 조회(1 unit)로 먼저 확인해서, 실패할 만들기 호출(50 units)을 하지 않는다.
 * 그 밖의 사용자에게는 조회를 더하지 않는다.
 */
export async function makePlaylist(key: StoreKey, title: string, privacy: "private" | "unlisted" | "public"): Promise<Playlist> {
  if (noChannel.has(key)) await myPlaylists(key);
  const made = await createPlaylist(key, title, privacy);
  forgetPlaylists(key);
  return made;
}

/** '나중에 볼' 재생목록 ID. 저장해 둔 것이 지워졌으면 이름으로 찾고, 없으면 비공개로 만든다. */
export async function watchLaterId(key: StoreKey, create: boolean): Promise<string | null> {
  const lists = await myPlaylists(key);
  const saved = (await loadStore(key)).watchLaterPlaylistId;
  const found = lists.find((p) => p.id === saved) ?? lists.find((p) => p.title === WATCH_LATER_TITLE);
  if (found) {
    if (found.id !== saved) await updateStore(key, (d) => (d.watchLaterPlaylistId = found.id));
    return found.id;
  }
  if (!create) return null;
  const made = await makePlaylist(key, WATCH_LATER_TITLE, "private");
  await updateStore(key, (d) => (d.watchLaterPlaylistId = made.id));
  return made.id;
}

/*
 * 재생목록에 이 영상이 들어 있는지(playlistItems.list 1 unit). 조회 결과는 10분 동안 그대로 쓴다.
 * lazy-membership 옵션에서는 저장 창을 열 때 묻지 않고, SubTube 에서 넣고 뺀 결과를 7일 기억해서 체크 표시에 쓴다
 * (YouTube 에서 직접 바꾼 것은 모른다).
 */
const memberCache = new Map<string, { at: number; itemId: string | null }>();
const MEMBER_TTL_MS = 10 * 60 * 1000;
const KNOWN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MEMBER_MAX = 20_000;
const memberKey = (key: StoreKey, playlistId: string, videoId: string) => `${key}:${playlistId}:${videoId}`;

/** 기억하는 결과만 돌려준다(YouTube 를 조회하지 않음). 모르면 undefined. */
export function knownMembership(key: StoreKey, playlistId: string, videoId: string, ttl = KNOWN_TTL_MS): string | null | undefined {
  const hit = memberCache.get(memberKey(key, playlistId, videoId));
  return hit && Date.now() - hit.at < ttl ? hit.itemId : undefined;
}

export async function membership(key: StoreKey, playlistId: string, videoId: string): Promise<string | null> {
  const known = knownMembership(key, playlistId, videoId, MEMBER_TTL_MS);
  if (known !== undefined) return known;
  const itemId = await findPlaylistItem(key, playlistId, videoId);
  setMembership(key, playlistId, videoId, itemId);
  return itemId;
}

export function setMembership(key: StoreKey, playlistId: string, videoId: string, itemId: string | null) {
  const k = memberKey(key, playlistId, videoId);
  memberCache.delete(k);
  memberCache.set(k, { at: Date.now(), itemId });
  if (memberCache.size > MEMBER_MAX) memberCache.delete(memberCache.keys().next().value!);
}

const memberOwner = (k: string) => k.slice(0, k.indexOf(":"));

/** 계정 삭제: 이 사용자의 재생목록과 영상 포함 여부를 모두 지운다. */
export function forgetPlaylistUser(key: StoreKey) {
  playlistCache.delete(key);
  playlistInFlight.delete(key);
  noChannel.delete(key);
  for (const k of memberCache.keys()) if (memberOwner(k) === key) memberCache.delete(k);
}

/** 다시 쓰지 않을 만큼 오래된 항목을 지운다. */
export function prunePlaylistMemory(now = Date.now()) {
  for (const [k, v] of playlistCache) if (now - v.at >= PLAYLIST_TTL_MS) playlistCache.delete(k);
  for (const [k, at] of noChannel) if (now - at >= KNOWN_TTL_MS) noChannel.delete(k);
  for (const [k, v] of memberCache) if (now - v.at >= KNOWN_TTL_MS) memberCache.delete(k);
}

/** 지금 메모리에 재생목록 정보가 남아 있는 사용자들. */
export function playlistUsers(): Set<StoreKey> {
  return new Set([...playlistCache.keys(), ...noChannel.keys(), ...[...memberCache.keys()].map(memberOwner)]);
}
