import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { config, isMockMode } from "@/lib/config";
import { buildAuthUrl } from "@/lib/google";
import { cookieOptions } from "@/lib/session";

export async function GET() {
  if (isMockMode()) return NextResponse.redirect(new URL("/", config.baseUrl));
  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(buildAuthUrl(state));
  res.cookies.set("oauth_state", state, { ...cookieOptions, maxAge: 600 });
  return res;
}
