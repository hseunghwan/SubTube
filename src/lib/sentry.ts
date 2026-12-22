// Sentry 공통 설정. 브라우저와 서버가 같은 규칙으로 개인정보를 지우고 보낸다.
// 보내는 것: 오류 메시지, 스택 트레이스, 오류가 난 페이지의 경로(물음표 뒤 제외), 브라우저·OS 정보, 언어·시간대.
// 보내지 않는 것: 직전 조작 기록(breadcrumb), 주소의 영상·채널 ID 와 검색어, 이메일, 쿠키, 토큰, 계정 내용, 세션(접속) 집계.
import type { ErrorEvent, ExhaustiveDataCollection } from "@sentry/node";

export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || "";

// 운영 빌드에서 DSN 이 있을 때만 켠다. 로컬 개발(next dev)에서는 꺼져 있다.
export const SENTRY_ENABLED = process.env.NODE_ENV === "production" && SENTRY_DSN !== "";

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Google OAuth 토큰(ya29.…, 1//…), Bearer 헤더 값, 그리고 민감한 쿼리 파라미터 값. q 는 검색어(/api/search, /api/search-history).
const GOOGLE_TOKEN = /\b(?:ya29\.[\w.-]+|1\/\/[\w.-]{20,})/g;
const BEARER = /\b(Bearer)\s+[\w.~+/-]+=*/gi;
const SECRET_PARAM =
  /\b(q|v|code|state|token|access_token|refresh_token|id_token|client_secret|session|ticket|key|auth|password)=([^&#\s"']+)/gi;
/** 주소(전체 URL 또는 /경로)의 ? 나 # 뒤. 영상·채널 ID 와 검색어가 여기에 들어간다. */
const URL_TAIL = /((?:https?:\/\/[^\s"'<>?#]+|(?<![\w.])\/[\w\-./]*))[?#][^\s"'<>)]*/g;

/** 오류 메시지처럼 자유로운 글에 섞인 주소의 쿼리, 토큰, 이메일을 가린다. */
export function scrubString(s: string): string {
  return s
    .replace(URL_TAIL, "$1")
    .replace(GOOGLE_TOKEN, "[token]")
    .replace(BEARER, "$1 [token]")
    .replace(SECRET_PARAM, "$1=[filtered]")
    .replace(EMAIL, "[email]");
}

function scrubValue(v: unknown, depth = 0): unknown {
  if (typeof v === "string") return scrubString(v);
  if (v === null || typeof v !== "object") return v;
  if (depth > 6) return undefined;
  if (Array.isArray(v)) return v.map((x) => scrubValue(x, depth + 1));
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrubValue(x, depth + 1)]));
}

/** 남기는 부가 정보. 여기 없는 것(앱이 붙인 임의의 값 등)은 버린다. */
const CONTEXTS = ["browser", "os", "device", "app", "runtime", "culture", "react", "trace"];

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  delete event.user;
  // 직전 조작: 누른 버튼·링크의 이름(영상 제목, 채널 이름, 검색어), 열었던 주소, 서버 요청, console 출력.
  delete event.breadcrumbs;
  // SDK 가 오류를 낸 이벤트 처리기의 인자(누른 요소의 이름 등)를 여기에 붙인다.
  delete event.extra;
  if (event.request) {
    const ua = Object.entries(event.request.headers ?? {}).find(([k]) => /^user-agent$/i.test(k));
    event.request = {
      ...(event.request.url ? { url: event.request.url.split(/[?#]/)[0] } : {}),
      ...(event.request.method ? { method: event.request.method } : {}),
      ...(ua ? { headers: { "User-Agent": ua[1] } } : {}),
    };
  }
  if (event.message) event.message = scrubString(event.message);
  if (event.logentry) event.logentry = scrubValue(event.logentry) as typeof event.logentry;
  if (event.transaction) event.transaction = scrubString(event.transaction);
  for (const ex of event.exception?.values ?? []) {
    if (ex.value) ex.value = scrubString(ex.value);
    for (const f of ex.stacktrace?.frames ?? []) {
      // 페이지에 직접 든 스크립트의 파일 이름은 페이지 주소다.
      if (f.filename) f.filename = scrubString(f.filename);
      if (f.abs_path) f.abs_path = scrubString(f.abs_path);
      delete f.vars;
    }
  }
  if (event.contexts) {
    event.contexts = Object.fromEntries(
      Object.entries(event.contexts)
        .filter(([k]) => CONTEXTS.includes(k))
        .map(([k, v]) => [k, scrubValue(v)]),
    ) as typeof event.contexts;
  }
  if (event.tags) event.tags = scrubValue(event.tags) as typeof event.tags;
  return event;
}

/**
 * SDK 11 은 sendDefaultPii 를 없애고(주면 조용히 무시한다) dataCollection 으로 바꿨으며, 적지 않은 항목은 모두 켜진 것으로 본다.
 * ExhaustiveDataCollection 이라 SDK 를 올려 새 항목이 생기면 tsc 가 실패한다: 그때 켤지 정한다.
 */
const dataCollection = {
  userInfo: false, // 사용자 항목과 IP. 끄면 Sentry 에 IP 를 추정하지 말라고(infer_ip: never) 알린다.
  cookies: false,
  httpHeaders: { request: { allow: ["user-agent"] }, response: false },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  frameContextLines: 5, // 우리 소스 코드
} satisfies ExhaustiveDataCollection;

export const sentryOptions = {
  dsn: SENTRY_DSN,
  enabled: SENTRY_ENABLED,
  environment: "production",
  dataCollection,
  // tracesSampleRate 를 두지 않아 성능 추적(트레이스 헤더 포함)은 아예 꺼져 있다. 오류만 보낸다.
  maxBreadcrumbs: 0,
  beforeSend: (event: ErrorEvent) => scrubEvent(event),
  beforeBreadcrumb: () => null,
};

/** 브라우저 기본 통합에서 뺄 것: 직전 조작 기록(Breadcrumbs, Console)과 페이지를 열 때마다 보내는 접속 집계(BrowserSession). */
const DROPPED_INTEGRATIONS = ["Breadcrumbs", "Console", "BrowserSession"];
export const browserIntegrations = <T extends { name: string }>(defaults: T[]): T[] =>
  defaults.filter((i) => !DROPPED_INTEGRATIONS.includes(i.name));
