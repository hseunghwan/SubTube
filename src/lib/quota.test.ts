// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { test } from "node:test";
import { setBounded } from "./bounded.ts";
import { QuotaMeter, quotaDay } from "./quota.ts";

test("reads cost 1 unit and writes cost 50, per Pacific-time day", () => {
  const t = Date.parse("2026-12-16T07:59:00Z"); // 23:59 PST, 12-15
  const m = new QuotaMeter(undefined, t);
  m.add("GET", "videos", t);
  m.add("POST", "videos/rate", t);
  assert.deepEqual(m.today(t), { day: "2026-12-15", units: 51, byOp: { "GET videos": 1, "POST videos/rate": 50 } });
  const next = t + 2 * 60e3; // 00:01 PST, 12-16: quota resets
  m.add("GET", "videos", next);
  assert.deepEqual(m.today(next), { day: "2026-12-16", units: 1, byOp: { "GET videos": 1 } });
});

test("a saved count is restored only for the same day", () => {
  const t = Date.parse("2026-12-16T12:00:00Z");
  assert.equal(new QuotaMeter({ day: quotaDay(t), units: 7, byOp: {} }, t).today(t).units, 7);
  assert.equal(new QuotaMeter({ day: "2020-01-01", units: 7, byOp: {} }, t).today(t).units, 0);
});

test("bounded maps drop the oldest entry and refresh a key on re-set", () => {
  const m = new Map<string, number>();
  for (const k of ["a", "b", "c"]) setBounded(m, k, 1, 3);
  setBounded(m, "a", 2, 3);
  setBounded(m, "d", 1, 3);
  assert.deepEqual([...m.keys()], ["c", "a", "d"]);
});
