import { randomBytes } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { APP_COOKIE, isChallenge } from "@/lib/appLogin";
import { config, isMockMode } from "@/lib/config";
import { buildAuthUrl } from "@/lib/google";
import { cookieOptions } from "@/lib/session";

export async function GET(req: NextRequest) {
  if (isMockMode()) return NextResponse.redirect(new URL("/", config.baseUrl));
  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(buildAuthUrl(state));
  res.cookies.set("oauth_state", state, { ...cookieOptions, maxAge: 600 });
  // 안드로이드 앱이 Custom Tab 으로 연 로그인(lib/appLogin.ts). 웹 로그인은 남아 있던 앱 표시를 지운다.
  const challenge = req.nextUrl.searchParams.get("app");
  if (isChallenge(challenge)) res.cookies.set(APP_COOKIE, challenge, { ...cookieOptions, maxAge: 600 });
  else res.cookies.set(APP_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  return res;
}
