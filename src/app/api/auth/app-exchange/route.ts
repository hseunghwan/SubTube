import { NextResponse } from "next/server";
import { redeemAppCode } from "@/lib/appLogin";
import { config } from "@/lib/config";
import { SESSION_COOKIE, encodeSession, sessionCookieOptions, setAuthEvent } from "@/lib/session";
import { loadStore } from "@/lib/store";

/**
 * 안드로이드 앱 WebView 가 Custom Tab 로그인에서 받은 일회용 코드를 세션 쿠키로 바꾼다(lib/appLogin.ts).
 * 코드와 verifier 는 사용자 지정 헤더로만 받는다: 다른 사이트의 폼이나 링크로는 보낼 수 없어서
 * 남의 계정으로 로그인시키는 요청(login CSRF)을 막고, URL·로그에도 남지 않는다.
 */
export async function GET(req: Request) {
  const code = req.headers.get("x-subtube-code") ?? "";
  const verifier = req.headers.get("x-subtube-verifier") ?? "";
  const who = code && verifier ? redeemAppCode(code, verifier) : null;
  if (!who) {
    const res = NextResponse.redirect(new URL("/?auth_error=app_exchange", config.baseUrl));
    res.headers.set("Cache-Control", "no-store");
    return res;
  }
  const saved = await loadStore(who.sub);
  const res = NextResponse.redirect(new URL(saved.selected.length ? "/" : "/channels", config.baseUrl));
  res.headers.set("Cache-Control", "no-store");
  res.cookies.set(SESSION_COOKIE, await encodeSession(who.sub, who.email), sessionCookieOptions);
  setAuthEvent(res, who.isNew);
  return res;
}
