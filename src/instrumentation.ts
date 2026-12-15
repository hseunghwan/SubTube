// 서버(Node.js)·엣지 쪽 Sentry. 요청 처리 중 난 오류는 onRequestError 로 보낸다.
import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" || process.env.NEXT_RUNTIME === "edge") {
    Sentry.init(sentryOptions);
  }
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // 예전 평문 토큰 파일을 서버가 요청을 받기 전에 한 번 암호화한다.
    const { encryptExistingTokens } = await import("@/lib/store");
    const n = await encryptExistingTokens();
    if (n) console.log(`[subtube] encrypted OAuth tokens in ${n} user file(s)`);
  }
}

export const onRequestError = Sentry.captureRequestError;
