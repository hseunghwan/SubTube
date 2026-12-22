import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { readCookie, setCookie } from "../server/web";
import { AUTH_EVENT_COOKIE, analyticsEnabled } from "./analytics";
import { config, isAllowedEmail, isMockMode } from "./config";
import { MOCK_KEY, storeExists, type StoreKey } from "./store";

export const SESSION_COOKIE = "sf_session";
const MAX_AGE_S = 60 * 60 * 24 * 180; // 180일

export type Session = { sub: string; email: string; exp: number };

let secretPromise: Promise<Buffer> | null = null;

/** 서명 키: env 가 없으면 데이터 폴더에 한 번 만들어 두고 계속 쓴다. */
function secret(): Promise<Buffer> {
  if (config.sessionSecret) return Promise.resolve(Buffer.from(config.sessionSecret));
  secretPromise ??= (async () => {
    const file = path.join(config.dataDir, ".session-secret");
    try {
      return Buffer.from((await fs.readFile(file, "utf8")).trim(), "hex");
    } catch {
      const s = randomBytes(32);
      await fs.mkdir(config.dataDir, { recursive: true, mode: 0o700 });
      await fs.writeFile(file, s.toString("hex"), { mode: 0o600, flag: "wx" }).catch(() => undefined);
      return Buffer.from((await fs.readFile(file, "utf8")).trim(), "hex");
    }
  })();
  return secretPromise;
}

async function sign(payload: string): Promise<string> {
  return createHmac("sha256", await secret()).update(payload).digest("base64url");
}

export async function encodeSession(sub: string, email: string): Promise<string> {
  const payload = Buffer.from(JSON.stringify({ sub, email, exp: Date.now() + MAX_AGE_S * 1000 })).toString("base64url");
  return `${payload}.${await sign(payload)}`;
}

export async function decodeSession(value: string | undefined): Promise<Session | null> {
  if (!value) return null;
  const [payload, mac] = value.split(".");
  if (!payload || !mac) return null;
  const expected = Buffer.from(await sign(payload));
  const got = Buffer.from(mac);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    if (typeof s.sub !== "string" || typeof s.email !== "string" || s.exp < Date.now()) return null;
    // 허용 목록에서 빠진 계정은 기존 세션도 무효
    if (!isAllowedEmail(s.email)) return null;
    return s;
  } catch {
    return null;
  }
}

export const cookieOptions = {
  httpOnly: true,
  secure: config.secureCookies,
  sameSite: "lax" as const,
  path: "/",
};

export const sessionCookieOptions = { ...cookieOptions, maxAge: MAX_AGE_S };

/**
 * 로그인이 끝난 응답에 GA 로 보낼 sign_up(우리 쪽 계정이 처음 생김)/login 표시를 둔다. 값은 그 낱말뿐이고
 * 클라이언트(lib/track.ts)가 읽자마자 지운다. 분석이 꺼져 있으면 두지 않는다.
 */
export function setAuthEvent(res: Response, isNew: boolean) {
  if (!analyticsEnabled()) return;
  setCookie(res, AUTH_EVENT_COOKIE, isNew ? "sign_up" : "login", { ...cookieOptions, httpOnly: false, maxAge: 300 });
}

export async function getSession(req: Request): Promise<Session | null> {
  return decodeSession(readCookie(req, SESSION_COOKIE));
}

export class UnauthorizedError extends Error {
  constructor() {
    super("Google 계정으로 다시 로그인해 주세요.");
  }
}

export class RateLimitError extends Error {
  constructor() {
    super("잠시 후 다시 시도해 주세요.");
  }
}

// 공개 서비스라 한 사용자가 공유 YouTube API 할당량을 다 쓰지 못하게 사용자별로 요청 수를 제한한다(프로세스 메모리, 고정 창).
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT = 300;
const rate = new Map<StoreKey, { start: number; count: number }>();

function checkRate(key: StoreKey) {
  const now = Date.now();
  const r = rate.get(key);
  if (!r || now - r.start >= RATE_WINDOW_MS) {
    rate.set(key, { start: now, count: 1 });
    if (rate.size > 10_000) pruneRates(now);
    return;
  }
  if (++r.count > RATE_LIMIT) throw new RateLimitError();
}

/** 이 사용자의 요청 수 기록을 지운다(계정 삭제). */
export function forgetRate(key: StoreKey) {
  rate.delete(key);
}

export function pruneRates(now = Date.now()) {
  for (const [k, v] of rate) if (now - v.start >= RATE_WINDOW_MS) rate.delete(k);
}

/** API 에서 쓸 저장소 키. 목업 모드는 인증 없이 "mock", 실제 모드는 세션의 사용자. */
export async function requireUser(req: Request): Promise<{ key: StoreKey; session: Session | null }> {
  if (isMockMode()) return { key: MOCK_KEY, session: null };
  const session = await getSession(req);
  // 연결을 해제한 계정이면 다른 기기에 남은 세션도 받지 않는다.
  if (!session || !(await storeExists(session.sub))) throw new UnauthorizedError();
  checkRate(session.sub);
  return { key: session.sub, session };
}

/** 상태를 바꾸는 요청은 같은 출처에서 온 것만 받는다(CSRF 방지 보강). */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // 같은 출처 fetch 의 일부(구형 브라우저)는 Origin 을 생략한다; SameSite=Lax 가 1차 방어
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    const o = new URL(origin);
    return o.origin === new URL(config.baseUrl).origin || o.host === host;
  } catch {
    return false;
  }
}
