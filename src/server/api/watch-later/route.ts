import { addToPlaylist } from "@/lib/google";
import { errorResponse, forbidden } from "@/lib/http";
import { isSameOrigin, requireUser } from "@/lib/session";
import { MOCK_KEY } from "@/lib/store";
import { VIDEO_ID, WATCH_LATER_TITLE, membership, setMembership, watchLaterId } from "@/lib/ytwrite";

/**
 * '나중에 볼 동영상에 저장'. YouTube WL 재생목록은 API 로 추가할 수 없어서(400 playlistOperationUnsupported)
 * 내 비공개 재생목록 '나중에 볼'에 넣는다(없으면 만든다).
 */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const { key } = await requireUser(req);
    const body = (await req.json().catch(() => ({}))) as { videoId?: unknown };
    const videoId = typeof body.videoId === "string" ? body.videoId : "";
    if (!VIDEO_ID.test(videoId) || key === MOCK_KEY) return Response.json({ error: "bad_request" }, { status: 400 });
    const id = (await watchLaterId(key, true))!;
    const already = !!(await membership(key, id, videoId));
    if (!already) setMembership(key, id, videoId, await addToPlaylist(key, id, videoId));
    return Response.json({ playlistId: id, title: WATCH_LATER_TITLE, already });
  } catch (e) {
    return errorResponse(e);
  }
}
