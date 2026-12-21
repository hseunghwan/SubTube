// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { test } from "node:test";
import { decideAxis, MAX_PULL, pullDistance, shouldRefresh, SLOP, THRESHOLD } from "./pullGesture.ts";

test("direction waits for the slop, then only a mostly-downward move is a pull", () => {
  assert.equal(decideAxis(0, SLOP - 1), "pending");
  assert.equal(decideAxis(2, 20), "pull");
  assert.equal(decideAxis(0, -20), "none"); // 위로 밀면 평소 스크롤
  assert.equal(decideAxis(20, 4), "none"); // 가로 스와이프는 탭 이동 몫
  assert.equal(decideAxis(-20, 18), "none"); // 대각선은 가로 쪽으로 양보
});

test("pull distance is damped and capped", () => {
  assert.equal(pullDistance(-30), 0);
  assert.equal(pullDistance(0), 0);
  assert.ok(pullDistance(40) < 40);
  assert.ok(pullDistance(10_000) <= MAX_PULL);
  assert.ok(pullDistance(100) > pullDistance(90));
});

test("a short tug does not refresh, a full pull does", () => {
  assert.equal(shouldRefresh(pullDistance(40)), false);
  assert.equal(shouldRefresh(pullDistance(120)), true);
  assert.equal(shouldRefresh(THRESHOLD), true);
});
