import path from "path";
import { QUOTA_OPTIONS, type QuotaOption } from "./types";

// 서버 전용 설정. 클라이언트 ID가 없거나 SUBTUBE_MOCK=1이면 목업 모드로 동작한다.
const baseUrl = (process.env.SUBTUBE_BASE_URL ?? "http://localhost:3417").replace(/\/$/, "");

export const config = {
  clientId: process.env.GOOGLE_CLIENT_ID ?? "",
  clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  baseUrl,
  /** 프록시(Cloudflare Tunnel) 뒤에서도 공개 주소 기준으로 HTTPS 여부를 판단한다. */
  secureCookies: baseUrl.startsWith("https://"),
  dataDir: path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.SUBTUBE_DATA_DIR ?? "data"),
  /** 로그인을 허용할 Google 계정. 쉼표로 구분. "*" 이면 누구나(공개 서비스), 비우면 아무도 로그인할 수 없다. */
  allowedEmails: (process.env.SUBTUBE_ALLOWED_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
  sessionSecret: process.env.SUBTUBE_SESSION_SECRET ?? "",
  /** 화면 동작을 바꾸는 할당량 절약 옵션(types.ts 의 QUOTA_OPTIONS). 모르는 이름은 무시한다. */
  quotaOptions: new Set(
    (process.env.SUBTUBE_QUOTA_OPTIONS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter((s): s is QuotaOption => (QUOTA_OPTIONS as readonly string[]).includes(s)),
  ) as ReadonlySet<QuotaOption>,
};

export const redirectUri = `${config.baseUrl}/api/auth/callback`;

export function isMockMode(): boolean {
  return process.env.SUBTUBE_MOCK === "1" || !config.clientId || !config.clientSecret;
}

export function isAllowedEmail(email: string): boolean {
  return config.allowedEmails.includes("*") || config.allowedEmails.includes(email.trim().toLowerCase());
}
