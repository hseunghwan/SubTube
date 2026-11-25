import { createPlaylist, fetchMyPlaylists, findPlaylistItem, type Playlist } from "./google";
import { loadStore, updateStore, type StoreKey } from "./store";

export const VIDEO_ID = /^[\w-]{11}$/;
export const PLAYLIST_ID = /^[\w-]{2,64}$/;
export const CHANNEL_ID = /^UC[\w-]{22}$/;

/** YouTube '나중에 볼 동영상'(WL)은 API 가 추가를 막는다(playlistOperationUnsupported). 대신 쓰는 내 비공개 재생목록 이름. */
export const WATCH_LATER_TITLE = "나중에 볼";

const playlistCache = new Map<StoreKey, { at: number; items: Playlist[] }>();
const PLAYLIST_TTL_MS = 10 * 60 * 1000;

export async function myPlaylists(key: StoreKey, force = false): Promise<Playlist[]> {
  const hit = playlistCache.get(key);
  if (!force && hit && Date.now() - hit.at < PLAYLIST_TTL_MS) return hit.items;
  const items = await fetchMyPlaylists(key);
  playlistCache.set(key, { at: Date.now(), items });
  return items;
}

export function forgetPlaylists(key: StoreKey) {
  playlistCache.delete(key);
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
  const made = await createPlaylist(key, WATCH_LATER_TITLE, "private");
  forgetPlaylists(key);
  await updateStore(key, (d) => (d.watchLaterPlaylistId = made.id));
  return made.id;
}

const memberCache = new Map<string, { at: number; itemId: string | null }>();
const MEMBER_TTL_MS = 10 * 60 * 1000;

export async function membership(key: StoreKey, playlistId: string, videoId: string): Promise<string | null> {
  const k = `${key}:${playlistId}:${videoId}`;
  const hit = memberCache.get(k);
  if (hit && Date.now() - hit.at < MEMBER_TTL_MS) return hit.itemId;
  const itemId = await findPlaylistItem(key, playlistId, videoId);
  memberCache.set(k, { at: Date.now(), itemId });
  return itemId;
}

export function setMembership(key: StoreKey, playlistId: string, videoId: string, itemId: string | null) {
  memberCache.set(`${key}:${playlistId}:${videoId}`, { at: Date.now(), itemId });
}
