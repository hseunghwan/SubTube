// Sentry 공통 설정. 클라이언트·서버·엣지 모두 같은 규칙으로 개인정보를 지우고 보낸다.
// 보내는 것: 오류 메시지, 스택 트레이스, 브라우저·OS 정보. 보내지 않는 것: 이메일, 쿠키, 토큰, 계정 내용.
import type { ErrorEvent, Breadcrumb } from "@sentry/nextjs";

export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || "";

// 운영 빌드에서 DSN 이 있을 때만 켠다. 로컬 개발(next dev)에서는 꺼져 있다.
export const SENTRY_ENABLED = process.env.NODE_ENV === "production" && SENTRY_DSN !== "";

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Google OAuth 토큰(ya29.…, 1//…), Bearer 헤더 값, 그리고 민감한 쿼리 파라미터 값. q 는 검색어(/api/search, /api/search-history).
const GOOGLE_TOKEN = /\b(?:ya29\.[\w.-]+|1\/\/[\w.-]{20,})/g;
const BEARER = /\b(Bearer)\s+[\w.~+/-]+=*/gi;
const SECRET_PARAM =
  /\b(q|code|state|token|access_token|refresh_token|id_token|client_secret|session|ticket|key|auth|password)=([^&#\s"']+)/gi;
const SECRET_KEY = /cookie|authorization|token|secret|password|session|email|code|state/i;

export function scrubString(s: string): string {
  return s
    .replace(GOOGLE_TOKEN, "[token]")
    .replace(BEARER, "$1 [token]")
    .replace(SECRET_PARAM, "$1=[filtered]")
    .replace(EMAIL, "[email]");
}

function scrubValue(v: unknown, depth: number): unknown {
  if (typeof v === "string") return scrubString(v);
  if (depth > 6 || v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map((x) => scrubValue(x, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    out[k] = SECRET_KEY.test(k) && typeof x === "string" ? "[filtered]" : scrubValue(x, depth + 1);
  }
  return out;
}

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  delete event.user;
  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;
    delete event.request.query_string;
    if (event.request.headers) {
      const keep: Record<string, string> = {};
      for (const [k, v] of Object.entries(event.request.headers)) {
        if (/^(user-agent|accept-language|referer|content-type)$/i.test(k)) keep[k] = scrubString(v);
      }
      event.request.headers = keep;
    }
    if (event.request.url) event.request.url = scrubString(event.request.url.split("?")[0]);
  }
  if (event.message) event.message = scrubString(event.message);
  for (const ex of event.exception?.values ?? []) {
    if (ex.value) ex.value = scrubString(ex.value);
  }
  if (event.extra) event.extra = scrubValue(event.extra, 0) as typeof event.extra;
  if (event.contexts) event.contexts = scrubValue(event.contexts, 0) as typeof event.contexts;
  if (event.tags) event.tags = scrubValue(event.tags, 0) as typeof event.tags;
  if (event.breadcrumbs) event.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb);
  return event;
}

export function scrubBreadcrumb(b: Breadcrumb): Breadcrumb {
  if (b.message) b.message = scrubString(b.message);
  if (b.data) b.data = scrubValue(b.data, 0) as typeof b.data;
  return b;
}

export const sentryOptions = {
  dsn: SENTRY_DSN,
  enabled: SENTRY_ENABLED,
  environment: "production",
  sendDefaultPii: false,
  // tracesSampleRate 를 두지 않아 성능 추적(트레이스 헤더 포함)은 아예 꺼져 있다. 오류만 보낸다.
  maxBreadcrumbs: 30,
  beforeSend: (event: ErrorEvent) => scrubEvent(event),
  beforeBreadcrumb: (b: Breadcrumb) => scrubBreadcrumb(b),
};
