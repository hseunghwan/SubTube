import { analyticsEnabled, claimMilestone, type Milestone } from "@/lib/analytics";
import { errorResponse, forbidden } from "@/lib/http";
import { isSameOrigin, requireUser } from "@/lib/session";
import { updateStore } from "@/lib/store";

/** 계정당 한 번만 보내는 GA 이벤트(지금은 first_video_play)를 보내도 되는지 묻고 표시한다. first_channel_selected 는 /api/selection 이 정한다. */
const ALLOWED: Milestone[] = ["first_video_play"];

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const { key } = await requireUser(req);
    const { name } = (await req.json().catch(() => ({}))) as { name?: unknown };
    if (!ALLOWED.includes(name as Milestone)) return Response.json({ error: "bad_request" }, { status: 400 });
    if (!analyticsEnabled()) return Response.json({ first: false });
    let first = false;
    await updateStore(key, (d) => {
      first = claimMilestone(d, name as Milestone);
    });
    return Response.json({ first });
  } catch (e) {
    return errorResponse(e);
  }
}
