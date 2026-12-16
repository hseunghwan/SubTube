import { config } from "@/lib/config";
import { fetchRating, rateVideo, type Rating } from "@/lib/google";
import { errorResponse, forbidden } from "@/lib/http";
import { isSameOrigin, requireUser } from "@/lib/session";
import { MOCK_KEY, loadStore, updateStore } from "@/lib/store";
import { VIDEO_ID } from "@/lib/ytwrite";

const MAX_RATINGS = 500;

/**
 * 내 평가와 좋아요 수(getRating + videos.list, 2 units). local-rating 옵션이 켜져 있으면 YouTube 를 조회하지 않고
 * SubTube 에서 누른 평가만 돌려준다(0 unit, 좋아요 수는 화면이 피드의 영상 정보 값을 쓴다).
 */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!VIDEO_ID.test(id)) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    const { key } = await requireUser(req);
    if (key === MOCK_KEY) return Response.json({ rating: "none" });
    if (!config.quotaOptions.has("local-rating")) return Response.json(await fetchRating(key, id));
    const rating: Rating = (await loadStore(key)).ratings?.[id] ?? "none";
    return Response.json({ rating });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 사용자가 누른 좋아요/싫어요/취소만 반영한다(videos.rate 50 units). */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const { key } = await requireUser(req);
    const body = (await req.json().catch(() => ({}))) as { id?: unknown; rating?: unknown };
    const id = typeof body.id === "string" ? body.id : "";
    const rating = body.rating as Rating;
    if (!VIDEO_ID.test(id) || !["like", "dislike", "none"].includes(rating)) {
      return Response.json({ error: "bad_request" }, { status: 400 });
    }
    if (key === MOCK_KEY) return Response.json({ rating });
    await rateVideo(key, id, rating);
    await updateStore(key, (d) => {
      const r = { ...d.ratings };
      delete r[id];
      if (rating !== "none") r[id] = rating;
      const ids = Object.keys(r);
      for (const old of ids.slice(0, Math.max(0, ids.length - MAX_RATINGS))) delete r[old];
      d.ratings = r;
    });
    return Response.json({ rating });
  } catch (e) {
    return errorResponse(e);
  }
}
