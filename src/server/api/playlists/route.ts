import { config } from "@/lib/config";
import { NoChannelError, addToPlaylist, mapPrivacy } from "@/lib/google";
import { errorResponse, forbidden } from "@/lib/http";
import { mapLimit } from "@/lib/rss";
import { isSameOrigin, requireUser } from "@/lib/session";
import { MOCK_KEY } from "@/lib/store";
import { VIDEO_ID, knownMembership, makePlaylist, membership, myPlaylists, setMembership, watchLaterId } from "@/lib/ytwrite";

/**
 * 내 재생목록(playlists.list 50개당 1 unit, 10분 캐시)과 이 영상이 들어 있는지(재생목록마다 playlistItems.list 1 unit).
 * lazy-membership 옵션이 켜져 있으면 들어 있는지는 SubTube 에서 넣고 뺀 기록으로만 표시하고 YouTube 에 묻지 않는다.
 * 그때 실제 확인은 항목을 누를 때 /api/playlists/item 이 한다.
 */
export async function GET(req: Request) {
  const video = new URL(req.url).searchParams.get("video") ?? "";
  if (!VIDEO_ID.test(video)) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    const { key } = await requireUser(req);
    if (key === MOCK_KEY) return Response.json({ items: [], watchLaterId: null });
    const [lists, wl] = await Promise.all([myPlaylists(key), watchLaterId(key, false)]);
    const items = config.quotaOptions.has("lazy-membership")
      ? lists.map((p) => ({ ...p, contains: !!knownMembership(key, p.id, video) }))
      : await mapLimit(lists, 8, async (p) => ({ ...p, contains: !!(await membership(key, p.id, video)) }));
    return Response.json({ items, watchLaterId: wl });
  } catch (e) {
    if (e instanceof NoChannelError) return Response.json({ items: [], watchLaterId: null });
    return errorResponse(e);
  }
}

/** 새 재생목록을 만들고(사용자가 이름·공개 범위를 정함) 이 영상을 넣는다. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const { key } = await requireUser(req);
    const body = (await req.json().catch(() => ({}))) as { title?: unknown; privacy?: unknown; videoId?: unknown };
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 150) : "";
    const videoId = typeof body.videoId === "string" ? body.videoId : "";
    if (!title || (videoId && !VIDEO_ID.test(videoId))) return Response.json({ error: "bad_request" }, { status: 400 });
    if (key === MOCK_KEY) return Response.json({ error: "bad_request" }, { status: 400 });
    const made = await makePlaylist(key, title, mapPrivacy(body.privacy));
    if (videoId) setMembership(key, made.id, videoId, await addToPlaylist(key, made.id, videoId));
    return Response.json({ playlist: { ...made, count: videoId ? 1 : 0, contains: !!videoId } });
  } catch (e) {
    return errorResponse(e);
  }
}
