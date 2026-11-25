import type { NextRequest } from "next/server";
import { fetchSubscriptions } from "@/lib/google";
import { errorResponse } from "@/lib/http";
import { mockChannels } from "@/lib/mock";
import { requireUser } from "@/lib/session";
import { MOCK_KEY, loadStore, updateStore } from "@/lib/store";

export async function GET(req: NextRequest) {
  const refresh = req.nextUrl.searchParams.get("refresh") === "1";
  try {
    const { key } = await requireUser();
    const store = await loadStore(key);
    if (key === MOCK_KEY) {
      return Response.json({ channels: mockChannels(), selected: store.selected, fetchedAt: Date.now() });
    }
    if (!refresh && store.channels) {
      return Response.json({ channels: store.channels.items, selected: store.selected, fetchedAt: store.channels.fetchedAt });
    }
    const items = await fetchSubscriptions(key);
    const fetchedAt = Date.now();
    const saved = await updateStore(key, (d) => {
      d.channels = { fetchedAt, items };
    });
    return Response.json({ channels: items, selected: saved.selected, fetchedAt });
  } catch (e) {
    return errorResponse(e);
  }
}
