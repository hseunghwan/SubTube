// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { test } from "node:test";
import { commitDistance, dragOffset, inEdge, lockAxis, stepTab, swipeDirection } from "./swipeTabs.ts";

const TABS = ["video", "short", "live", "all"] as const;

test("가장자리에서 시작한 터치는 무시한다", () => {
  assert.equal(inEdge(10, 390), true);
  assert.equal(inEdge(385, 390), true);
  assert.equal(inEdge(195, 390), false);
});

test("축 잠금: 가로가 세로보다 분명히 커야 x", () => {
  assert.equal(lockAxis(5, 3), "pending");
  assert.equal(lockAxis(20, 5), "x");
  assert.equal(lockAxis(20, 15), "y");
  assert.equal(lockAxis(3, 30), "y");
});

test("스와이프 방향: 왼쪽으로 밀면 다음, 오른쪽이면 이전", () => {
  assert.equal(swipeDirection(-120, 10, 400, 390), 1);
  assert.equal(swipeDirection(120, 10, 400, 390), -1);
});

test("짧거나 대각선이면 바꾸지 않는다", () => {
  assert.equal(swipeDirection(-50, 5, 400, 390), 0); // 느리고 짧다
  assert.equal(swipeDirection(-120, 100, 400, 390), 0); // 대각선
  assert.equal(swipeDirection(-50, 5, 60, 390), 1); // 빠르게 튕김
  assert.equal(swipeDirection(-30, 0, 20, 390), 0); // 튕겨도 너무 짧다
});

test("탭 이동 거리는 폭 25%, 최대 80px", () => {
  assert.equal(commitDistance(240), 60);
  assert.equal(commitDistance(1200), 80);
});

test("탭 순서대로 옮기고 끝에서는 멈춘다", () => {
  assert.equal(stepTab(TABS, "video", 1), "short");
  assert.equal(stepTab(TABS, "all", -1), "live");
  assert.equal(stepTab(TABS, "video", -1), null);
  assert.equal(stepTab(TABS, "all", 1), null);
});

test("Shorts 가 숨겨지면 보이는 탭만 따른다", () => {
  const visible = TABS.filter((k) => k !== "short");
  assert.equal(stepTab(visible, "video", 1), "live");
  assert.equal(stepTab(visible, "live", -1), "video");
});

test("끌기 오프셋은 살짝, 끝에서는 더 무겁게", () => {
  assert.equal(dragOffset(-100, true), -35);
  assert.equal(dragOffset(-1000, true), -96);
  assert.equal(dragOffset(100, false), 12);
  assert.equal(dragOffset(1000, false), 32);
});
