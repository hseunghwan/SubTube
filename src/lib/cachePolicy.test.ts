// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { test } from "node:test";
import { detailTtlMs } from "./cachePolicy.ts";

const now = Date.parse("2026-12-16T00:00:00Z");
const ago = (ms: number) => new Date(now - ms).toISOString();
const H = 3600e3;

test("live or upcoming videos are refreshed every 10 minutes", () => {
  assert.equal(detailTtlMs(ago(400 * 24 * H), { isLive: true }, now), 10 * 60e3);
});

test("older videos keep their details longer", () => {
  assert.equal(detailTtlMs(ago(2 * H), { isLive: false }, now), H);
  assert.equal(detailTtlMs(ago(3 * 24 * H), { isLive: false }, now), 24 * H);
  assert.equal(detailTtlMs(ago(90 * 24 * H), { isLive: false }, now), 7 * 24 * H);
});

test("an unparsable date is treated as new", () => {
  assert.equal(detailTtlMs("not-a-date", { isLive: false }, now), H);
});
