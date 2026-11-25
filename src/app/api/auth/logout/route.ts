import { NextResponse } from "next/server";
import { forbidden } from "@/lib/http";
import { SESSION_COOKIE, cookieOptions, isSameOrigin } from "@/lib/session";

// 이 기기의 세션만 끝낸다. 저장된 YouTube 토큰은 다른 기기(폰 PWA 등)가 계속 쓰도록 남겨 둔다.
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  return res;
}
