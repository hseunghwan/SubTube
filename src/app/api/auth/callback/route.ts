import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { APP_COOKIE, appReturnUrl, createAppCode, isChallenge } from "@/lib/appLogin";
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
  // 안드로이드 앱 로그인이면 결과를 브라우저가 아니라 앱으로 돌려보낸다(lib/appLogin.ts).
  const challenge = jar.get(APP_COOKIE)?.value;
  const app = isChallenge(challenge) ? challenge : null;
  if (challenge !== undefined) jar.delete(APP_COOKIE);
  const fail = (reason: string) =>
    app ? NextResponse.redirect(appReturnUrl({ error: reason })) : to(`/?auth_error=${encodeURIComponent(reason)}`);

  const err = q.get("error");
  if (err) return fail(err);
  const code = q.get("code");
  if (!code || !expected || q.get("state") !== expected) return fail("state_mismatch");

  let result;
  try {
    result = await exchangeCode(code);
  } catch (e) {
    console.error(e);
    return fail("token_exchange");
  }
  const { identity, tokens } = result;

  // 허용 목록에 없는 계정은 토큰을 저장하지 않고 즉시 폐기한다.
  if (!identity.emailVerified || !isAllowedEmail(identity.email)) {
    console.warn(`subtube: 허용되지 않은 계정의 로그인 거부 (${identity.email || "이메일 없음"})`);
    await revokeToken(tokens.refreshToken ?? tokens.accessToken);
    return fail("not_allowed");
  }

  await migrateLegacy(identity.sub);
  const saved = await updateStore(identity.sub, (d) => {
    d.email = identity.email;
    d.tokens = { ...tokens, refreshToken: tokens.refreshToken ?? d.tokens?.refreshToken };
  });

  if (app) {
    const res = NextResponse.redirect(appReturnUrl({ code: createAppCode(identity.sub, identity.email, app) }));
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  // 권한 추가로 다시 동의한 경우처럼 이미 고른 채널이 있으면 피드로, 처음이면 채널 고르기로.
  const res = to(saved.selected.length ? "/" : "/channels");
  res.cookies.set(SESSION_COOKIE, await encodeSession(identity.sub, identity.email), sessionCookieOptions);
  return res;
}
