import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
};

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
