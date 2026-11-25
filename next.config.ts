import type { NextConfig } from "next";

// 예전 공개 주소들. 같은 경로를 SUBFEED_BASE_URL(새 주소)로 301 리디렉트한다.
const LEGACY_HOSTS = (process.env.SUBFEED_LEGACY_HOSTS ?? "tube.cycle1223.com")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const BASE_URL = (process.env.SUBFEED_BASE_URL ?? "").replace(/\/$/, "");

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
  async redirects() {
    if (!BASE_URL.startsWith("https://")) return [];
    return LEGACY_HOSTS.map((host) => ({
      source: "/:path*",
      has: [{ type: "host" as const, value: host }],
      destination: `${BASE_URL}/:path*`,
      statusCode: 301 as const,
    }));
  },
};

export default nextConfig;
