import { analyticsEnabled, claimMilestone } from "@/lib/analytics";
import { fetchVideoChannel, resolveChannel } from "@/lib/google";
import { errorResponse, forbidden } from "@/lib/http";
import { cachedVideoChannel } from "@/lib/search";
import { isSameOrigin, requireUser } from "@/lib/session";
import { MAX_EXTRA, MOCK_KEY, loadStore, updateStore, type StoreData } from "@/lib/store";
import { VIDEO_ID } from "@/lib/ytwrite";

const knownChannel = (d: StoreData, id: string) =>
  d.channels?.items.find((c) => c.id === id) ?? d.extraChannels.find((c) => c.id === id);

const notFound = () =>
  Response.json({ error: "video_not_found", message: "영상을 찾을 수 없어요. 비공개이거나 삭제된 영상일 수 있어요." }, { status: 404 });

/**
 * 공유받은 영상의 채널을 피드 선택에 넣는다. 구독하지 않은 채널이면 직접 추가한 채널로 넣는다(YouTube 구독은 바꾸지 않는다).
 * 할당량: 영상→채널은 이미 가진 데이터에 없을 때 1 unit, 채널 이름·썸네일은 구독·직접 추가 목록에 없을 때 1 unit.
 */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const { key } = await requireUser(req);
    const body = (await req.json().catch(() => null)) as { video?: unknown } | null;
    const video = body?.video;
    if (typeof video !== "string" || !VIDEO_ID.test(video)) return Response.json({ error: "bad_request" }, { status: 400 });
    if (key === MOCK_KEY) return Response.json({ error: "mock_unavailable", message: "체험 모드에서는 채널을 직접 추가할 수 없어요." }, { status: 400 });

    const owner = cachedVideoChannel(video) ?? (await fetchVideoChannel(key, video));
    if (!owner) return notFound();
    const before = await loadStore(key);
    const known = knownChannel(before, owner.id);
    if (before.selected.includes(owner.id)) {
      return Response.json({ channel: known ?? { ...owner, thumbnail: "" }, already: true });
    }
    const channel = known ?? (await resolveChannel(key, owner.id));
    // 영상은 있는데 채널이 조회되지 않는다. 비공개·삭제 영상 안내와 섞지 않는다.
    if (!channel) return Response.json({ error: "channel_unavailable", message: "채널을 추가하지 못했어요. 잠시 후 다시 시도해 주세요." }, { status: 404 });

    let already = false;
    let full = false;
    let firstChannelSelected = false;
    await updateStore(key, (d) => {
      if (d.selected.includes(channel.id)) {
        already = true;
        return;
      }
      if (!knownChannel(d, channel.id)) {
        if (d.extraChannels.length >= MAX_EXTRA) {
          full = true;
          return;
        }
        d.extraChannels = [...d.extraChannels, channel];
      }
      d.selected = [...d.selected, channel.id];
      if (analyticsEnabled()) firstChannelSelected = claimMilestone(d, "first_channel_selected");
    });
    if (full) return Response.json({ error: "too_many", message: `채널은 ${MAX_EXTRA}개까지 직접 추가할 수 있어요. 추가하려면 기존 채널을 하나 제거해 주세요.`, max: MAX_EXTRA }, { status: 400 });
    const subscribed = !!before.channels?.items.some((c) => c.id === channel.id);
    return Response.json({ channel: subscribed ? channel : { ...channel, extra: true }, already, firstChannelSelected });
  } catch (e) {
    return errorResponse(e);
  }
}
