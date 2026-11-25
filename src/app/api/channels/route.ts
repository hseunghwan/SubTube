import type { NextRequest } from "next/server";
import { isMockMode } from "@/lib/config";
import { fetchSubscriptions } from "@/lib/google";
import { errorResponse } from "@/lib/http";
import { mockChannels } from "@/lib/mock";
import { loadStore, updateStore } from "@/lib/store";

export async function GET(req: NextRequest) {
  const mock = isMockMode();
  const refresh = req.nextUrl.searchParams.get("refresh") === "1";
  try {
    const store = await loadStore(mock);
    if (mock) {
      return Response.json({ channels: mockChannels(), selected: store.selected, fetchedAt: Date.now() });
    }
    if (!refresh && store.channels) {
      return Response.json({ channels: store.channels.items, selected: store.selected, fetchedAt: store.channels.fetchedAt });
    }
    const items = await fetchSubscriptions();
    const fetchedAt = Date.now();
    const saved = await updateStore(false, (d) => {
      d.channels = { fetchedAt, items };
    });
    return Response.json({ channels: items, selected: saved.selected, fetchedAt });
  } catch (e) {
    return errorResponse(e);
  }
}
