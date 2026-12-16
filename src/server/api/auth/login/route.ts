import { randomBytes } from "crypto";
import { UTM_COOKIE, pickUtm } from "@/lib/analytics";
import { APP_COOKIE, isChallenge } from "@/lib/appLogin";
import { config, isMockMode } from "@/lib/config";
import { buildAuthUrl } from "@/lib/google";
import { cookieOptions } from "@/lib/session";
import { redirect, setCookie } from "@/server/web";

export async function GET(req: Request) {
  if (isMockMode()) return redirect(new URL("/", config.baseUrl));
  const state = randomBytes(16).toString("hex");
  const res = redirect(buildAuthUrl(state));
  setCookie(res, "oauth_state", state, { ...cookieOptions, maxAge: 600 });
  // 안드로이드 앱이 Custom Tab 으로 연 로그인(lib/appLogin.ts). 웹 로그인은 남아 있던 앱 표시를 지운다.
  const challenge = new URL(req.url).searchParams.get("app");
  if (isChallenge(challenge)) setCookie(res, APP_COOKIE, challenge, { ...cookieOptions, maxAge: 600 });
  else setCookie(res, APP_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  // 로그인 버튼을 누른 페이지(같은 출처 Referer)의 utm_* 를 콜백까지 들고 간다(callback/route.ts).
  const utm = utmFromReferer(req);
  setCookie(res, UTM_COOKIE, utm, { ...cookieOptions, maxAge: utm ? 600 : 0 });
  return res;
}

function utmFromReferer(req: Request): string {
  try {
    const ref = new URL(req.headers.get("referer") ?? "");
    if (ref.origin !== new URL(config.baseUrl).origin) return "";
    return pickUtm(ref.searchParams);
  } catch {
    return "";
  }
}
