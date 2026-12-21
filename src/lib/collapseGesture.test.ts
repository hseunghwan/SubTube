import assert from "node:assert/strict";
import { test } from "node:test";
import { decideAxis, dragLook, shouldCollapse, VelocityTracker } from "./collapseGesture.ts";

test("8px 안쪽 움직임은 아직 손짓이 아니다", () => {
  assert.equal(decideAxis(3, 5), null);
});

test("아래로 더 많이 움직이면 접기, 옆·위는 다른 손짓", () => {
  assert.equal(decideAxis(4, 20), "down");
  assert.equal(decideAxis(20, 20), "down");
  assert.equal(decideAxis(30, 10), "other");
  assert.equal(decideAxis(-30, 10), "other");
  assert.equal(decideAxis(0, -20), "other");
});

test("끄는 만큼 영상이 줄고 아래 내용이 흐려진다", () => {
  const vh = 800;
  assert.deepEqual(dragLook(0, vh), { scale: 1, contentOpacity: 1 });
  assert.equal(dragLook(100, vh).contentOpacity, 0.5);
  assert.equal(dragLook(200, vh).contentOpacity, 0);
  assert.equal(dragLook(480, vh).scale, 0.5);
  assert.equal(dragLook(2000, vh).scale, 0.5);
  assert.deepEqual(dragLook(-50, vh), { scale: 1, contentOpacity: 1 });
});

test("화면 20% 넘게 끌었거나 빠르게 내렸으면 접는다", () => {
  assert.equal(shouldCollapse(100, 800, 0), false);
  assert.equal(shouldCollapse(161, 800, 0), true);
  assert.equal(shouldCollapse(60, 800, 0.6), true);
  assert.equal(shouldCollapse(60, 800, 0.4), false);
});

test("속도는 최근 움직임으로 잰다", () => {
  const v = new VelocityTracker(100);
  v.add(0, 0);
  v.add(100, 400); // 천천히 끌다가
  v.add(100, 900); // 멈춘 뒤
  v.add(101, 1000);
  assert.ok(v.velocity() < 0.05);
  const f = new VelocityTracker(100);
  f.add(0, 0);
  f.add(40, 40);
  f.add(80, 80);
  assert.equal(f.velocity(), 1);
});
