import { setBounded } from "@/lib/bounded";
import { fetchPinnedComment, type PinnedComment } from "@/lib/google";
import { errorResponse } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { MOCK_KEY } from "@/lib/store";
import { CHANNEL_ID, VIDEO_ID } from "@/lib/ytwrite";

const cache = new Map<string, { at: number; comment: PinnedComment | null }>();
const TTL_MS = 60 * 60 * 1000;

/** 시청 화면의 고정 댓글(commentThreads.list 1 unit, 1시간 캐시). 없으면 comment: null. */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const video = sp.get("video") ?? "";
  const channel = sp.get("channel") ?? "";
  if (!VIDEO_ID.test(video) || !CHANNEL_ID.test(channel)) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    const { key } = await requireUser(req);
    if (key === MOCK_KEY) return Response.json({ comment: null });
    const hit = cache.get(video);
    if (hit && Date.now() - hit.at < TTL_MS) return Response.json({ comment: hit.comment });
    const comment = await fetchPinnedComment(key, video, channel);
    setBounded(cache, video, { at: Date.now(), comment }, 5_000);
    return Response.json({ comment });
  } catch (e) {
    return errorResponse(e);
  }
}
