import type { NextRequest } from "next/server";
import { fetchSubscriptions } from "@/lib/google";
import { errorResponse } from "@/lib/http";
import { mockChannels } from "@/lib/mock";
import { requireUser } from "@/lib/session";
import { MOCK_KEY, loadStore, mergeChannels, updateStore } from "@/lib/store";

export async function GET(req: NextRequest) {
  const refresh = req.nextUrl.searchParams.get("refresh") === "1";
  try {
    const { key } = await requireUser();
    const store = await loadStore(key);
    if (key === MOCK_KEY) {
      return Response.json({
        channels: mergeChannels(mockChannels(), store.extraChannels),
        selected: store.selected,
        fetchedAt: Date.now(),
      });
    }
    // 개인정보처리방침: 저장한 구독 목록은 30일이 지나면 새로 받는다.
    const stale = store.channels && Date.now() - store.channels.fetchedAt > 30 * 24 * 60 * 60 * 1000;
    if (!refresh && store.channels && !stale) {
      return Response.json({
        channels: mergeChannels(store.channels.items, store.extraChannels),
        selected: store.selected,
        fetchedAt: store.channels.fetchedAt,
      });
    }
    const items = await fetchSubscriptions(key);
    const fetchedAt = Date.now();
    const saved = await updateStore(key, (d) => {
      d.channels = { fetchedAt, items };
    });
    return Response.json({ channels: mergeChannels(items, saved.extraChannels), selected: saved.selected, fetchedAt });
  } catch (e) {
    return errorResponse(e);
  }
}
