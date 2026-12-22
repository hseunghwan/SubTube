import { UTM_COOKIE, pickUtm } from "@/lib/analytics";
import { APP_COOKIE, appReturnUrl, createAppCode, isChallenge } from "@/lib/appLogin";
import { config, isAllowedEmail } from "@/lib/config";
import { exchangeCode, revokeToken } from "@/lib/google";
import { SESSION_COOKIE, encodeSession, sessionCookieOptions, setAuthEvent } from "@/lib/session";
import { migrateLegacy, storeExists, updateStore } from "@/lib/store";
import { deleteCookie, readCookie, redirect, setCookie } from "@/server/web";

function to(path: string) {
  return redirect(new URL(path, config.baseUrl));
}

export async function GET(req: Request) {
  const res = await handle(req);
  // 콜백에서 다 쓴 임시 쿠키는 결과와 상관없이 지운다(Next 의 cookies().delete() 와 같은 Set-Cookie).
  deleteCookie(res, "oauth_state");
  for (const name of [APP_COOKIE, UTM_COOKIE]) if (readCookie(req, name) !== undefined) deleteCookie(res, name);
  return res;
}

async function handle(req: Request): Promise<Response> {
  const q = new URL(req.url).searchParams;
  const expected = readCookie(req, "oauth_state");
  // 안드로이드 앱 로그인이면 결과를 브라우저가 아니라 앱으로 돌려보낸다(lib/appLogin.ts).
  const challenge = readCookie(req, APP_COOKIE);
  const app = isChallenge(challenge) ? challenge : null;
  // 랜딩 URL 의 utm_* (로그인 라우트가 잠시 둔 것). 로그인 뒤 첫 화면에 다시 붙여 GA 캠페인이 OAuth 왕복을 넘어 이어지게 한다.
  const utmCookie = readCookie(req, UTM_COOKIE);
  const utm = pickUtm(new URLSearchParams(utmCookie ?? ""));
  const fail = (reason: string) =>
    app ? redirect(appReturnUrl({ error: reason })) : to(`/?auth_error=${encodeURIComponent(reason)}`);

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

  // 우리 쪽 사용자 파일이 처음 생기는 로그인이면 GA sign_up, 아니면 login(클라이언트에는 이 표시만 넘긴다).
  const isNew = !(await storeExists(identity.sub));
  await migrateLegacy(identity.sub);
  const saved = await updateStore(identity.sub, (d) => {
    if (isNew) d.milestones ??= [];
    d.email = identity.email;
    // 거절된 리프레시 토큰은 이어 쓰지 않는다.
    d.tokens = { ...tokens, refreshToken: tokens.refreshToken ?? (d.authLostAt ? undefined : d.tokens?.refreshToken) };
    delete d.authLostAt;
  }, { create: true });

  if (app) {
    const res = redirect(appReturnUrl({ code: createAppCode(identity.sub, identity.email, app, isNew) }));
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  // 권한 추가로 다시 동의한 경우처럼 이미 고른 채널이 있으면 피드로, 처음이면 채널 고르기로.
  const res = to((saved.selected.length ? "/" : "/channels") + (utm ? `?${utm}` : ""));
  setCookie(res, SESSION_COOKIE, await encodeSession(identity.sub, identity.email), sessionCookieOptions);
  setAuthEvent(res, isNew);
  return res;
}
