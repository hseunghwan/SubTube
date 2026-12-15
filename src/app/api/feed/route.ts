import type { NextRequest } from "next/server";
import { cursorOf, getFeedPage, PAGE_SIZE } from "@/lib/feed";
import { NotLoggedInError } from "@/lib/google";
import { errorResponse } from "@/lib/http";
import { mockVideos } from "@/lib/mock";
import { requireUser } from "@/lib/session";
import { MOCK_KEY, loadStore } from "@/lib/store";
import type { FeedKind } from "@/lib/types";

const KINDS: FeedKind[] = ["all", "video", "short", "live"];

/**
 * GET /api/feed?cursor=&limit=&kind=video|short|live|all (기본 video)&channel=&shorts=0|1&refresh=1
 * 최신순 한 페이지와 다음 페이지 커서를 준다. channel 은 고른 채널 중 하나로 좁힐 때만.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const force = sp.get("refresh") === "1";
  const cursor = sp.get("cursor");
  const channel = sp.get("channel");
  const hideShorts = sp.get("shorts") === "0";
  const limit = Number(sp.get("limit")) || PAGE_SIZE;
  const kind = (sp.get("kind") ?? "video") as FeedKind;
  if (!KINDS.includes(kind)) return Response.json({ error: "bad_request" }, { status: 400 });
  if ((cursor && cursor.length > 120) || (channel && !/^UC[\w-]{22}$/.test(channel))) {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  try {
    const { key } = await requireUser();
    const store = await loadStore(key);
    const ids = channel ? store.selected.filter((id) => id === channel) : store.selected;
    if (key === MOCK_KEY) {
      const all = mockVideos(ids)
        // 목업 영상에는 라이브가 없다.
        .filter((v) => kind !== "live" && (kind === "short" ? v.isShort : !(hideShorts || kind !== "all") || !v.isShort))
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || b.id.localeCompare(a.id));
      const start = cursor ? all.findIndex((v) => cursorOf(v) === cursor) + 1 : 0;
      const videos = all.slice(start, start + limit);
      const hasMore = start + limit < all.length;
      return Response.json({ videos, nextCursor: videos.length ? cursorOf(videos.at(-1)!) : null, hasMore, errors: [] });
    }
    if (!store.tokens) return errorResponse(new NotLoggedInError());
    return Response.json(await getFeedPage(key, ids, { cursor, limit, kind, hideShorts, force }));
  } catch (e) {
    return errorResponse(e);
  }
}
