import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isMockMode } from "@/lib/config";
import { buildAuthUrl } from "@/lib/google";

export async function GET() {
  if (isMockMode()) redirect("/?mock=1");
  const state = randomBytes(16).toString("hex");
  (await cookies()).set("oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  redirect(buildAuthUrl(state));
}
