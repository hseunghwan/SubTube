import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { config, isAllowedEmail } from "@/lib/config";
import { exchangeCode, revokeToken } from "@/lib/google";
import { SESSION_COOKIE, encodeSession, sessionCookieOptions } from "@/lib/session";
import { migrateLegacy, updateStore } from "@/lib/store";

function to(path: string) {
  return NextResponse.redirect(new URL(path, config.baseUrl));
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const jar = await cookies();
  const expected = jar.get("oauth_state")?.value;
  jar.delete("oauth_state");

  const err = q.get("error");
  if (err) return to(`/?auth_error=${encodeURIComponent(err)}`);
  const code = q.get("code");
  if (!code || !expected || q.get("state") !== expected) return to("/?auth_error=state_mismatch");

  let result;
  try {
    result = await exchangeCode(code);
  } catch (e) {
    console.error(e);
    return to("/?auth_error=token_exchange");
  }
  const { identity, tokens } = result;

  // 허용 목록에 없는 계정은 토큰을 저장하지 않고 즉시 폐기한다.
  if (!identity.emailVerified || !isAllowedEmail(identity.email)) {
    console.warn(`subtube: 허용되지 않은 계정의 로그인 거부 (${identity.email || "이메일 없음"})`);
    await revokeToken(tokens.refreshToken ?? tokens.accessToken);
    return to("/?auth_error=not_allowed");
  }

  await migrateLegacy(identity.sub);
  const saved = await updateStore(identity.sub, (d) => {
    d.email = identity.email;
    d.tokens = { ...tokens, refreshToken: tokens.refreshToken ?? d.tokens?.refreshToken };
  });

  // 권한 추가로 다시 동의한 경우처럼 이미 고른 채널이 있으면 피드로, 처음이면 채널 고르기로.
  const res = to(saved.selected.length ? "/" : "/channels");
  res.cookies.set(SESSION_COOKIE, await encodeSession(identity.sub, identity.email), sessionCookieOptions);
  return res;
}
