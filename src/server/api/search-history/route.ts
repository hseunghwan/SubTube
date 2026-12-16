import { errorResponse, forbidden } from "@/lib/http";
import { isSameOrigin, requireUser } from "@/lib/session";
import { loadStore, updateStore } from "@/lib/store";

const MAX = 30;
const clean = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, 100) : "");

/** 최근 검색어(최신순). */
export async function GET(req: Request) {
  try {
    const { key } = await requireUser(req);
    return Response.json({ items: (await loadStore(key)).searchHistory ?? [] });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 검색어 추가: 같은 검색어는 맨 앞으로 옮기고 30개까지만 둔다. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const { key } = await requireUser(req);
    const q = clean(((await req.json().catch(() => ({}))) as { q?: unknown }).q);
    if (!q) return Response.json({ error: "bad_request" }, { status: 400 });
    const saved = await updateStore(key, (d) => {
      d.searchHistory = [q, ...(d.searchHistory ?? []).filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, MAX);
    });
    return Response.json({ items: saved.searchHistory });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 검색어 하나 삭제(?q=). */
export async function DELETE(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  try {
    const { key } = await requireUser(req);
    const q = clean(new URL(req.url).searchParams.get("q"));
    const saved = await updateStore(key, (d) => {
      d.searchHistory = (d.searchHistory ?? []).filter((x) => x !== q);
    });
    return Response.json({ items: saved.searchHistory });
  } catch (e) {
    return errorResponse(e);
  }
}
