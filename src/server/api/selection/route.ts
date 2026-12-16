import { analyticsEnabled, claimMilestone } from "@/lib/analytics";
import { errorResponse, forbidden } from "@/lib/http";
import { isSameOrigin, requireUser } from "@/lib/session";
import { updateStore } from "@/lib/store";

export async function PUT(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const { key } = await requireUser(req);
    const body = (await req.json()) as { selected?: unknown };
    if (
      !Array.isArray(body.selected) ||
      body.selected.length > 5000 ||
      !body.selected.every((x) => typeof x === "string" && x.length < 64)
    ) {
      return Response.json({ error: "bad_request" }, { status: 400 });
    }
    const selected = [...new Set(body.selected as string[])];
    // 처음으로 채널을 하나 이상 저장하면 GA first_channel_selected 를 한 번 보내게 한다(계정당 한 번, 표시는 사용자 파일).
    let firstChannelSelected = false;
    await updateStore(key, (d) => {
      d.selected = selected;
      if (selected.length && analyticsEnabled()) firstChannelSelected = claimMilestone(d, "first_channel_selected");
    });
    return Response.json({ selected, firstChannelSelected });
  } catch (e) {
    return errorResponse(e);
  }
}
