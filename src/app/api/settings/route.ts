import { isMockMode } from "@/lib/config";
import { updateStore } from "@/lib/store";

export async function PUT(req: Request) {
  const body = (await req.json()) as { hideShorts?: unknown; playMode?: unknown };
  const saved = await updateStore(isMockMode(), (d) => {
    if (typeof body.hideShorts === "boolean") d.settings.hideShorts = body.hideShorts;
    if (body.playMode === "embed" || body.playMode === "tab") d.settings.playMode = body.playMode;
  });
  return Response.json({ settings: saved.settings });
}
