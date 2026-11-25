import { errorResponse, forbidden } from "@/lib/http";
import { isSameOrigin, requireUser } from "@/lib/session";
import { updateStore } from "@/lib/store";

export async function PUT(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const { key } = await requireUser();
    const body = (await req.json()) as { hideShorts?: unknown; playMode?: unknown };
    const saved = await updateStore(key, (d) => {
      if (typeof body.hideShorts === "boolean") d.settings.hideShorts = body.hideShorts;
      if (body.playMode === "embed" || body.playMode === "tab") d.settings.playMode = body.playMode;
    });
    return Response.json({ settings: saved.settings });
  } catch (e) {
    return errorResponse(e);
  }
}
