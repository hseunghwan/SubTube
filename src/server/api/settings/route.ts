import { errorResponse, forbidden } from "@/lib/http";
import { isSameOrigin, requireUser } from "@/lib/session";
import { updateStore } from "@/lib/store";

export async function PUT(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const { key } = await requireUser(req);
    const body = (await req.json()) as { playMode?: unknown; inlinePlayback?: unknown };
    const saved = await updateStore(key, (d) => {
      if (body.playMode === "embed" || body.playMode === "tab") d.settings.playMode = body.playMode;
      if (typeof body.inlinePlayback === "boolean") d.settings.inlinePlayback = body.inlinePlayback;
    });
    return Response.json({ settings: saved.settings });
  } catch (e) {
    return errorResponse(e);
  }
}
