import { NextResponse } from "next/server";
import { isMockMode } from "@/lib/config";
import { revokeToken } from "@/lib/google";
import { errorResponse, forbidden } from "@/lib/http";
import { SESSION_COOKIE, cookieOptions, isSameOrigin, requireUser } from "@/lib/session";
import { deleteStore, loadStore } from "@/lib/store";

// 계정 연결 해제: Google 토큰을 철회하고 서버에 저장한 이 사용자의 데이터를 모두 지운 뒤 세션을 끝낸다.
export async function DELETE(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  if (isMockMode()) return forbidden();
  try {
    const { key } = await requireUser();
    const { tokens } = await loadStore(key);
    if (tokens) await revokeToken(tokens.refreshToken ?? tokens.accessToken);
    await deleteStore(key);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
