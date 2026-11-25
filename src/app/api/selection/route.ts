import { errorResponse, forbidden } from "@/lib/http";
import { isSameOrigin, requireUser } from "@/lib/session";
import { updateStore } from "@/lib/store";

export async function PUT(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const { key } = await requireUser();
    const body = (await req.json()) as { selected?: unknown };
    if (
      !Array.isArray(body.selected) ||
      body.selected.length > 5000 ||
      !body.selected.every((x) => typeof x === "string" && x.length < 64)
    ) {
      return Response.json({ error: "bad_request" }, { status: 400 });
    }
    const selected = [...new Set(body.selected as string[])];
    await updateStore(key, (d) => {
      d.selected = selected;
    });
    return Response.json({ selected });
  } catch (e) {
    return errorResponse(e);
  }
}
