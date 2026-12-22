import { createHash, randomBytes, timingSafeEqual } from "crypto";

/*
 * 안드로이드 앱 로그인. Google 은 임베디드 WebView 안의 OAuth 를 막으므로(disallowed_useragent) 앱은 로그인만
 * Custom Tabs(시스템 브라우저)로 한다. 브라우저 쪽 세션 쿠키는 앱 WebView 와 공유되지 않으므로 다음처럼 넘긴다.
 *
 *   1. 앱이 verifier(무작위 32바이트)를 만들고 challenge = base64url(sha256(verifier)) 로
 *      Custom Tab 에서 /api/auth/login?app=<challenge> 를 연다. 서버는 challenge 를 쿠키(APP_COOKIE)에 둔다.
 *   2. 기존 콜백(/api/auth/callback, 같은 리디렉션 URI)이 state 를 확인하고 토큰을 저장한 뒤, 브라우저에는 세션을 주지 않고
 *      일회용 코드를 만들어 앱 전용 intent URL(subtube://auth?code=…, 패키지 지정)로 보낸다.
 *   3. 앱이 WebView 에서 /api/auth/app-exchange 를 코드와 verifier 헤더로 부르면, 서버는 challenge 를 확인하고
 *      코드를 지운 뒤 WebView 에 세션 쿠키를 준다.
 *
 * 코드는 한 번만, 2분 안에만 쓸 수 있고 verifier 없이는 쓸 수 없다(다른 앱이 가로채도 소용없다, PKCE 와 같은 원리).
 * 저장은 프로세스 메모리다(서버 하나, 재시작하면 진행 중인 로그인만 다시 하면 된다).
 */

export const APP_COOKIE = "oauth_app";
export const APP_PACKAGE = "com.cycle1223.subtube";
const CODE_TTL_MS = 2 * 60 * 1000;
const MAX_PENDING = 1000;

type Pending = { sub: string; email: string; challenge: string; isNew: boolean; exp: number };
const pending = new Map<string, Pending>();

/** base64url(sha256(32바이트)) 는 43자다. */
export function isChallenge(v: string | null | undefined): v is string {
  return !!v && /^[A-Za-z0-9_-]{43}$/.test(v);
}

function prune(now: number) {
  for (const [k, v] of pending) if (v.exp <= now) pending.delete(k);
}

/** 이 사용자의 쓰지 않은 로그인 코드와 기한이 지난 코드를 지운다. */
export function forgetAppCodes(sub?: string, now = Date.now()) {
  prune(now);
  if (sub) for (const [k, v] of pending) if (v.sub === sub) pending.delete(k);
}

/** isNew: 우리 쪽에 계정이 처음 생긴 로그인인지(GA sign_up/login 을 WebView 쪽에서 보내려고 넘긴다). */
export function createAppCode(sub: string, email: string, challenge: string, isNew = false): string {
  const now = Date.now();
  prune(now);
  if (pending.size >= MAX_PENDING) pending.delete(pending.keys().next().value!);
  const code = randomBytes(32).toString("base64url");
  pending.set(code, { sub, email, challenge, isNew, exp: now + CODE_TTL_MS });
  return code;
}

/** 코드를 쓰고 지운다. verifier 가 맞지 않아도 코드는 지운다(한 번만 시도할 수 있다). */
export function redeemAppCode(code: string, verifier: string): { sub: string; email: string; isNew: boolean } | null {
  const p = pending.get(code);
  if (!p) return null;
  pending.delete(code);
  if (p.exp <= Date.now()) return null;
  const got = Buffer.from(createHash("sha256").update(verifier).digest("base64url"));
  const want = Buffer.from(p.challenge);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  return { sub: p.sub, email: p.email, isNew: p.isNew };
}

/** 앱으로 돌아가는 URL. 패키지를 지정한 intent URL 이라 같은 스킴을 등록한 다른 앱으로 가지 않는다. */
export function appReturnUrl(params: Record<string, string>): string {
  const q = new URLSearchParams(params);
  return `intent://auth?${q}#Intent;scheme=subtube;package=${APP_PACKAGE};end`;
}
