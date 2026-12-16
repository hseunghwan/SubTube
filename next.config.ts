import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

// UI 는 정적 파일(out/)로만 만든다. API 와 쿠키 처리는 src/server 의 Node 서버가 맡고, 그 서버가 out/ 도 내보낸다.
// next dev 에서는 /api 를 개발용 API 서버(scripts/dev.mjs 가 띄움)로 넘긴다.
const dev = process.env.NODE_ENV === "development";
const nextConfig: NextConfig = dev
  ? { rewrites: async () => [{ source: "/api/:path*", destination: `http://127.0.0.1:${process.env.SUBTUBE_API_PORT ?? 3418}/api/:path*` }] }
  : { output: "export" };

// 소스맵은 빌드할 때 Sentry 로 올리고 공개 출력(.next/static)에서는 지운다.
// SENTRY_AUTH_TOKEN 이 없으면(로컬·CI·자체 호스팅) 업로드를 건너뛰고 빌드는 그대로 된다.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG || "cycle1223",
  project: process.env.SENTRY_PROJECT || "subtube-web",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: true,
  telemetry: false,
  widenClientFileUpload: true,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN, delete: true },
});
