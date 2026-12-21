import { resolveChannel } from "@/lib/google";
import { errorResponse, forbidden } from "@/lib/http";
import { isSameOrigin, requireUser } from "@/lib/session";
import { MOCK_KEY, updateStore } from "@/lib/store";

const MAX_EXTRA = 500;

/** 구독하지 않은 채널을 채널 ID / URL / @handle 로 추가하고 바로 피드 선택에 넣는다. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const { key } = await requireUser(req);
    if (key === MOCK_KEY) return Response.json({ error: "mock_unavailable", message: "체험 모드에서는 채널을 직접 추가할 수 없어요." }, { status: 400 });
    const body = (await req.json().catch(() => ({}))) as { input?: unknown };
    if (typeof body.input !== "string") return Response.json({ error: "bad_request" }, { status: 400 });
    let channel;
    try {
      channel = await resolveChannel(key, body.input);
    } catch (e) {
      if ((e as Error).message === "bad_input") {
        return Response.json(
          { error: "bad_input", message: "YouTube 채널 링크, @이름 또는 채널 ID를 입력해 주세요." },
          { status: 400 },
        );
      }
      throw e;
    }
    if (!channel) return Response.json({ error: "not_found", message: "채널을 찾지 못했어요. 링크나 @이름을 확인해 주세요." }, { status: 404 });
    const found = channel;
    let full = false;
    const saved = await updateStore(key, (d) => {
      const rest = d.extraChannels.filter((c) => c.id !== found.id);
      if (rest.length >= MAX_EXTRA) {
        full = true;
        return;
      }
      d.extraChannels = [...rest, found];
      if (!d.selected.includes(found.id)) d.selected = [...d.selected, found.id];
    });
    if (full) return Response.json({ error: "too_many", message: `채널은 ${MAX_EXTRA}개까지 직접 추가할 수 있어요. 추가하려면 기존 채널을 하나 제거해 주세요.`, max: MAX_EXTRA }, { status: 400 });
    return Response.json({ channel: { ...found, extra: true }, selected: saved.selected });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 직접 추가한 채널을 목록과 피드 선택에서 뺀다. */
export async function DELETE(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const { key } = await requireUser(req);
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!/^UC[\w-]{22}$/.test(id)) return Response.json({ error: "bad_request" }, { status: 400 });
    const saved = await updateStore(key, (d) => {
      d.extraChannels = d.extraChannels.filter((c) => c.id !== id);
      const subscribed = d.channels?.items.some((c) => c.id === id);
      if (!subscribed) d.selected = d.selected.filter((x) => x !== id);
    });
    return Response.json({ selected: saved.selected });
  } catch (e) {
    return errorResponse(e);
  }
}
