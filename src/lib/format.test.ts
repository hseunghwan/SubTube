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

test("화면 읽기용 조회수는 '조회수 …회'로 풀어 쓰고, 수 단위 뒤는 띄운다", () => {
  assert.equal(formatViews(130000), "조회수 13만 회");
  assert.equal(formatViews(532), "조회수 532회");
  assert.equal(formatViews(undefined), null);
});

test("올린 시간은 상대 시간으로 쓴다", () => {
  const now = Date.parse("2026-12-22T12:00:00Z");
  assert.equal(timeAgo("2026-12-22T02:00:00Z", now), "10시간 전");
  assert.equal(timeAgo("2026-12-21T12:00:00Z", now), "1일 전");
  // 단위 경계에서 내림한다(59분 59초 → 59분 전, 1시간 → 1시간 전). 예정 시각은 "후".
  assert.equal(timeAgo("2026-12-22T11:00:01Z", now), "59분 전");
  assert.equal(timeAgo("2026-12-22T11:00:00Z", now), "1시간 전");
  assert.equal(timeAgo("2026-12-22T14:00:00Z", now), "2시간 후");
  assert.equal(timeAgo("2026-12-22T11:59:30Z", now), "방금 전");
});
