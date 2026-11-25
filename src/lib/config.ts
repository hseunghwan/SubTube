// 서버 전용 설정. 클라이언트 ID가 없거나 SUBFEED_MOCK=1이면 목업 모드로 동작한다.
export const config = {
  clientId: process.env.GOOGLE_CLIENT_ID ?? "",
  clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  baseUrl: (process.env.SUBFEED_BASE_URL ?? "http://localhost:3417").replace(/\/$/, ""),
  dataDir: process.env.SUBFEED_DATA_DIR ?? "data",
};

export const redirectUri = `${config.baseUrl}/api/auth/callback`;

export function isMockMode(): boolean {
  return process.env.SUBFEED_MOCK === "1" || !config.clientId || !config.clientSecret;
}
