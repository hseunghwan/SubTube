import { addToPlaylist, removePlaylistItem } from "@/lib/google";
import { errorResponse, forbidden } from "@/lib/http";
import { isSameOrigin, requireUser } from "@/lib/session";
import { MOCK_KEY } from "@/lib/store";
import { PLAYLIST_ID, VIDEO_ID, membership, setMembership } from "@/lib/ytwrite";

async function parse(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { playlistId?: unknown; videoId?: unknown };
  const playlistId = typeof body.playlistId === "string" ? body.playlistId : "";
  const videoId = typeof body.videoId === "string" ? body.videoId : "";
  return PLAYLIST_ID.test(playlistId) && VIDEO_ID.test(videoId) ? { playlistId, videoId } : null;
}

/** 재생목록에 넣기(사용자가 체크했을 때만). 이미 들어 있었으면 already: true. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const { key } = await requireUser(req);
    const p = await parse(req);
    if (!p || key === MOCK_KEY) return Response.json({ error: "bad_request" }, { status: 400 });
    // 저장 창은 들어 있는지 모르는 채로 열리므로, 넣기 전에 확인한다(1 unit). 이미 있으면 넣지 않는다(50 units 절약).
    const already = !!(await membership(key, p.playlistId, p.videoId));
    if (!already) setMembership(key, p.playlistId, p.videoId, await addToPlaylist(key, p.playlistId, p.videoId));
    return Response.json({ contains: true, already });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 재생목록에서 빼기(사용자가 체크를 풀었을 때만). */
export async function DELETE(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const { key } = await requireUser(req);
    const p = await parse(req);
    if (!p || key === MOCK_KEY) return Response.json({ error: "bad_request" }, { status: 400 });
    const itemId = await membership(key, p.playlistId, p.videoId);
    if (itemId) await removePlaylistItem(key, itemId);
    setMembership(key, p.playlistId, p.videoId, null);
    return Response.json({ contains: false });
  } catch (e) {
    return errorResponse(e);
  }
}
