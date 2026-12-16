// cycle1223.com/logs 가 부르는 운영 API(계약: cycle1223 저장소 docs/ops/subtube-ops-contract.md).
//   GET /api/ops/health              /healthz 와 같은 내용
//   GET /api/ops/requests?from&to    요청 기록(epoch ms, from <= ts < to, 최대 31일)
// Authorization: Bearer <OPS_TOKEN>. OPS_TOKEN 이 없거나 헤더가 없거나 틀리면 엔드포인트가 있다는 것도 드러내지 않고 404.
import { createHash, timingSafeEqual } from "node:crypto";
import { MAX_RANGE_MS, type OpsRow } from "../lib/opsLog.ts";

export const OPS_PREFIX = "/api/ops/";

export type OpsDeps = {
  /** 비어 있으면 운영 API 와 요청 기록이 모두 꺼진다. */
  token: string;
  health: () => unknown;
  query: (from: number, to: number) => Promise<{ rows: OpsRow[]; truncated: boolean }>;
};

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
const notFound = () => json({ error: "not_found" }, 404);

/** 두 값을 같은 길이(sha256)로 바꿔서 상수 시간으로 비교한다. 길이도 드러나지 않는다. */
export function tokenMatches(header: string | null, token: string): boolean {
  if (!token || !header) return false;
  const m = /^Bearer[ ]+(\S+)\s*$/i.exec(header);
  if (!m) return false;
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(m[1]), digest(token));
}

/** epoch ms 정수만. "1e12", "12.5", 빈 값은 거절. */
function epochMs(v: string | null): number | null {
  if (v === null || !/^\d{1,15}$/.test(v)) return null;
  return Number(v);
}

export async function handleOps(req: Request, deps: OpsDeps): Promise<Response> {
  if (!tokenMatches(req.headers.get("authorization"), deps.token)) return notFound();
  const url = new URL(req.url);
  if (req.method !== "GET" && req.method !== "HEAD") return notFound();
  if (url.pathname === "/api/ops/health") return json(deps.health());
  if (url.pathname === "/api/ops/requests") {
    const from = epochMs(url.searchParams.get("from"));
    const to = epochMs(url.searchParams.get("to"));
    if (from === null || to === null || to < from || to - from > MAX_RANGE_MS) return json({ error: "bad_range" }, 400);
    return json(await deps.query(from, to));
  }
  return notFound();
}
