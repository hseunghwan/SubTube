import { isMockMode } from "@/lib/config";
import { revokeToken } from "@/lib/google";
import { errorResponse, forbidden } from "@/lib/http";
import { setCookie } from "@/server/web";
import { SESSION_COOKIE, cookieOptions, isSameOrigin, requireUser } from "@/lib/session";
import { deleteAccount } from "@/lib/accountDeletion";
import { loadStore } from "@/lib/store";

// 계정 연결 해제: Google 토큰을 철회하고 서버에 저장한 이 사용자의 데이터(계정 파일, 메모리, 요청 기록의 사용자 표시)를 지운 뒤 세션을 끝낸다.
export async function DELETE(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  if (isMockMode()) return forbidden();
  try {
    const { key } = await requireUser(req);
    const { tokens } = await loadStore(key);
    if (tokens) await revokeToken(tokens.refreshToken ?? tokens.accessToken);
    await deleteAccount(key);
    const res = Response.json({ ok: true });
    setCookie(res, SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
