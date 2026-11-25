import type { NextRequest } from "next/server";
import { buildFeed } from "@/lib/feed";
import { NotLoggedInError } from "@/lib/google";
import { errorResponse } from "@/lib/http";
import { mockVideos } from "@/lib/mock";
import { requireUser } from "@/lib/session";
import { MOCK_KEY, loadStore } from "@/lib/store";

export async function GET(req: NextRequest) {
  const force = req.nextUrl.searchParams.get("refresh") === "1";
  try {
    const { key } = await requireUser();
    const store = await loadStore(key);
    if (key === MOCK_KEY) {
      const videos = mockVideos(store.selected).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
      return Response.json({ videos, errors: [] });
    }
    if (!store.tokens) return errorResponse(new NotLoggedInError());
    return Response.json(await buildFeed(key, store.selected, force));
  } catch (e) {
    return errorResponse(e);
  }
}
