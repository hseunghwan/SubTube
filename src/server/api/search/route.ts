import { NotLoggedInError } from "@/lib/google";
import { errorResponse } from "@/lib/http";
import { searchVideos } from "@/lib/search";
import { MAX_QUERY_LENGTH } from "@/lib/searchText";
import { requireUser } from "@/lib/session";
import { MOCK_KEY, loadStore } from "@/lib/store";
import type { FeedKind } from "@/lib/types";

const KINDS: FeedKind[] = ["all", "video", "short", "live"];

/**
 * GET /api/search?q=&kind=video|short|live|all (기본 video)&channel=&cursor=
 * 로그인한 사용자가 고른 채널의 영상(옛 영상 포함)에서 제목·채널명·설명으로 찾는다. 칩(kind)과 채널 필터는 AND.
 * 검색어는 기록하지 않는다.
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") ?? "").trim();
  const cursor = sp.get("cursor");
  const channel = sp.get("channel");
  const kind = (sp.get("kind") ?? "video") as FeedKind;
  if (!KINDS.includes(kind) || !q || q.length > MAX_QUERY_LENGTH * 2 || (cursor && cursor.length > 120)) {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  try {
    const { key } = await requireUser(req);
    if (channel && !(key === MOCK_KEY ? /^mock-[a-z]+$/ : /^UC[\w-]{22}$/).test(channel)) {
      return Response.json({ error: "bad_request" }, { status: 400 });
    }
    const store = await loadStore(key);
    if (key !== MOCK_KEY && !store.tokens) return errorResponse(new NotLoggedInError());
    const ids = channel ? store.selected.filter((id) => id === channel) : store.selected;
    return Response.json(await searchVideos(key, ids, { q, kind, cursor }));
  } catch (e) {
    return errorResponse(e);
  }
}
