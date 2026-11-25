import { fetchRating, rateVideo, type Rating } from "@/lib/google";
import { errorResponse, forbidden } from "@/lib/http";
import { isSameOrigin, requireUser } from "@/lib/session";
import { MOCK_KEY } from "@/lib/store";
import { VIDEO_ID } from "@/lib/ytwrite";

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!VIDEO_ID.test(id)) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    const { key } = await requireUser();
    if (key === MOCK_KEY) return Response.json({ rating: "none", likeCount: 0 });
    return Response.json(await fetchRating(key, id));
  } catch (e) {
    return errorResponse(e);
  }
}

/** 사용자가 누른 좋아요/싫어요/취소만 반영한다. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const { key } = await requireUser();
    const body = (await req.json().catch(() => ({}))) as { id?: unknown; rating?: unknown };
    const id = typeof body.id === "string" ? body.id : "";
    const rating = body.rating as Rating;
    if (!VIDEO_ID.test(id) || !["like", "dislike", "none"].includes(rating)) {
      return Response.json({ error: "bad_request" }, { status: 400 });
    }
    if (key === MOCK_KEY) return Response.json({ rating });
    await rateVideo(key, id, rating);
    return Response.json({ rating });
  } catch (e) {
    return errorResponse(e);
  }
}
