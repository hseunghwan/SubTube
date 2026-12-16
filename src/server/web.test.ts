// node --test src/lib/*.test.ts src/server/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { test } from "node:test";
import { deleteCookie, readCookie, redirect, serializeCookie, setCookie } from "./web.ts";

const now = Date.parse("2026-12-16T00:00:00Z");
const opts = { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/" };

// 기대값은 예전 Next 서버(@edge-runtime/cookies)가 실제로 보낸 Set-Cookie 모양이다.
test("cookies are serialized the way Next did", () => {
  assert.equal(
    serializeCookie("oauth_state", "abc", { ...opts, maxAge: 600 }, now),
    "oauth_state=abc; Path=/; Expires=Wed, 16 Dec 2026 00:10:00 GMT; Max-Age=600; Secure; HttpOnly; SameSite=lax",
  );
  assert.equal(serializeCookie("oauth_app", "", { ...opts, maxAge: 0 }, now), "oauth_app=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=lax");
  assert.equal(serializeCookie("x", "a b;c", { path: "/" }, now), "x=a%20b%3Bc; Path=/");
});

test("deleting a cookie matches Next's cookies().delete()", () => {
  const res = new Response(null);
  deleteCookie(res, "oauth_state");
  assert.deepEqual(res.headers.getSetCookie(), ["oauth_state=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT"]);
});

test("readCookie finds one cookie and decodes it", () => {
  const req = new Request("http://x/", { headers: { cookie: "a=1; sf_session=eyJ.mac; utm=utm_source%3Dx" } });
  assert.equal(readCookie(req, "sf_session"), "eyJ.mac");
  assert.equal(readCookie(req, "utm"), "utm_source=x");
  assert.equal(readCookie(req, "missing"), undefined);
});

test("redirects are 307 and can carry cookies", () => {
  const res = redirect("https://example.com/");
  setCookie(res, "a", "b", { path: "/" });
  assert.equal(res.status, 307);
  assert.equal(res.headers.get("location"), "https://example.com/");
  assert.equal(res.headers.getSetCookie().length, 1);
});
