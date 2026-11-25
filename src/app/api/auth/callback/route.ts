import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { exchangeCode } from "@/lib/google";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const jar = await cookies();
  const expected = jar.get("oauth_state")?.value;
  jar.delete("oauth_state");

  const err = q.get("error");
  if (err) redirect(`/?auth_error=${encodeURIComponent(err)}`);
  const code = q.get("code");
  if (!code || !expected || q.get("state") !== expected) redirect("/?auth_error=state_mismatch");

  try {
    await exchangeCode(code);
  } catch (e) {
    console.error(e);
    redirect("/?auth_error=token_exchange");
  }
  redirect("/channels");
}
