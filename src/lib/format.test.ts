// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { test } from "node:test";
import { compactNumber, formatViews, timeAgo } from "./format.ts";

test("조회수는 YouTube 앱 카드처럼 짧게 줄인다", () => {
  assert.equal(compactNumber(999), "999");
  assert.equal(compactNumber(4523), "4.5천");
  assert.equal(compactNumber(130000), "13만");
  assert.equal(compactNumber(1500000), "150만");
  assert.equal(compactNumber(123456789), "1.2억");
});

test("화면 읽기용 조회수는 '조회수 …회'로 풀어 쓴다", () => {
  assert.equal(formatViews(130000), "조회수 13만회");
  assert.equal(formatViews(undefined), null);
});

test("올린 시간은 상대 시간으로 쓴다", () => {
  const now = Date.parse("2026-12-22T12:00:00Z");
  assert.equal(timeAgo("2026-12-22T02:00:00Z", now), "10시간 전");
  assert.equal(timeAgo("2026-12-21T12:00:00Z", now), "어제");
});
