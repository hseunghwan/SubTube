import type { NextRequest } from "next/server";
import { isMockMode } from "@/lib/config";
import { buildFeed } from "@/lib/feed";
import { NotLoggedInError } from "@/lib/google";
import { errorResponse } from "@/lib/http";
import { mockVideos } from "@/lib/mock";
import { loadStore } from "@/lib/store";

export async function GET(req: NextRequest) {
  const mock = isMockMode();
  const force = req.nextUrl.searchParams.get("refresh") === "1";
  try {
    const store = await loadStore(mock);
    if (mock) {
      const videos = mockVideos(store.selected).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
      return Response.json({ videos, errors: [] });
    }
    if (!store.tokens) return errorResponse(new NotLoggedInError());
    return Response.json(await buildFeed(store.selected, force));
  } catch (e) {
    return errorResponse(e);
  }
}
