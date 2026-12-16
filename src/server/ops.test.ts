// node --test src/lib/*.test.ts src/server/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { test } from "node:test";
import { handleOps, tokenMatches, type OpsDeps } from "./ops.ts";

const TOKEN = "t".repeat(48);
const calls: [number, number][] = [];
const deps = (token = TOKEN): OpsDeps => ({
  token,
  health: () => ({ ok: true, version: "test", quota: { day: "2026-12-16", units: 3, byOp: {} } }),
  query: async (from, to) => {
    calls.push([from, to]);
    return { rows: [], truncated: false };
  },
});
const get = (p: string, auth?: string, method = "GET") =>
  new Request(`http://localhost:3417${p}`, { method, headers: auth ? { authorization: auth } : {} });

test("bearer token is compared exactly", () => {
  assert.equal(tokenMatches(`Bearer ${TOKEN}`, TOKEN), true);
  assert.equal(tokenMatches(`bearer ${TOKEN}`, TOKEN), true);
  assert.equal(tokenMatches(`Bearer ${TOKEN}x`, TOKEN), false);
  assert.equal(tokenMatches(`Bearer ${TOKEN.slice(1)}`, TOKEN), false);
  assert.equal(tokenMatches(TOKEN, TOKEN), false);
  assert.equal(tokenMatches(null, TOKEN), false);
  assert.equal(tokenMatches("Bearer ", ""), false);
  assert.equal(tokenMatches(`Bearer ${TOKEN}`, ""), false);
});

test("missing, wrong or unset token looks like a missing endpoint", async () => {
  for (const [req, d] of [
    [get("/api/ops/health"), deps()],
    [get("/api/ops/health", "Bearer wrong"), deps()],
    [get("/api/ops/requests?from=0&to=1", "Bearer wrong"), deps()],
    [get("/api/ops/health", "Bearer "), deps("")],
    [get("/api/ops/health", `Bearer ${TOKEN}`), deps("")],
  ] as const) {
    const r = await handleOps(req, d);
    assert.equal(r.status, 404);
    assert.deepEqual(await r.json(), { error: "not_found" });
    assert.equal(r.headers.get("cache-control"), "no-store");
  }
});

test("health returns the healthz body", async () => {
  const r = await handleOps(get("/api/ops/health", `Bearer ${TOKEN}`), deps());
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.deepEqual(await r.json(), { ok: true, version: "test", quota: { day: "2026-12-16", units: 3, byOp: {} } });
});

test("requests checks the range before reading", async () => {
  const auth = `Bearer ${TOKEN}`;
  const day = 86_400_000;
  calls.length = 0;
  const ok = await handleOps(get(`/api/ops/requests?from=1797400000000&to=${1797400000000 + 31 * day}`, auth), deps());
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { rows: [], truncated: false });
  assert.deepEqual(calls, [[1797400000000, 1797400000000 + 31 * day]]);
  for (const q of ["", "?from=1", "?to=1", "?from=a&to=b", "?from=1e12&to=2e12", "?from=10&to=5", "?from=-1&to=5", `?from=0&to=${31 * day + 1}`, "?from=1.5&to=2"]) {
    const r = await handleOps(get(`/api/ops/requests${q}`, auth), deps());
    assert.equal(r.status, 400, q);
    assert.deepEqual(await r.json(), { error: "bad_range" });
  }
  assert.equal(calls.length, 1);
});

test("unknown ops paths and other methods are 404 even with the token", async () => {
  const auth = `Bearer ${TOKEN}`;
  assert.equal((await handleOps(get("/api/ops/other", auth), deps())).status, 404);
  assert.equal((await handleOps(get("/api/ops/health", auth, "POST"), deps())).status, 404);
});
