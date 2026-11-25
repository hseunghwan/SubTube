import { isMockMode } from "@/lib/config";
import { updateStore } from "@/lib/store";

export async function PUT(req: Request) {
  const body = (await req.json()) as { selected?: unknown };
  if (!Array.isArray(body.selected) || !body.selected.every((x) => typeof x === "string")) {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const selected = [...new Set(body.selected as string[])];
  await updateStore(isMockMode(), (d) => {
    d.selected = selected;
  });
  return Response.json({ selected });
}
