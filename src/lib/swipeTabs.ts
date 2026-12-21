/*
 * 피드 탭(동영상·Shorts·라이브·전체)을 가로 스와이프로 넘기는 판정. 화면 요소와 떨어진 순수 계산만 둔다.
 *
 * - 화면 양쪽 EDGE_PX 안에서 시작한 터치는 Android 시스템 뒤로 가기 제스처 몫이라 무시한다.
 * - 처음 LOCK_PX 를 움직였을 때 가로가 세로의 LOCK_RATIO 배를 넘어야 가로 스와이프로 잡는다. 아니면 세로 스크롤에 맡긴다.
 * - 손을 떼었을 때 가로 이동이 commitDistance 이상이거나, FLICK 속도로 FLICK_MIN_PX 이상 튕겼으면 탭을 바꾼다.
 */

export const EDGE_PX = 32;
export const LOCK_PX = 10;
export const LOCK_RATIO = 1.5;
export const FLICK_MIN_PX = 40;
export const FLICK_PX_PER_MS = 0.5;

export type Axis = "pending" | "x" | "y";

/** 터치 시작 위치가 화면 가장자리(시스템 뒤로 가기 영역)인가. */
export function inEdge(startX: number, width: number): boolean {
  return startX < EDGE_PX || startX > width - EDGE_PX;
}

/** 지금까지 움직인 거리로 축을 정한다. 아직 정하기 이르면 "pending". */
export function lockAxis(dx: number, dy: number): Axis {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < LOCK_PX) return "pending";
  return ax > ay * LOCK_RATIO ? "x" : "y";
}

/** 탭을 바꾸는 가로 거리. 좁은 화면에서는 폭의 25%, 넓어도 80px 이면 충분하다. */
export function commitDistance(width: number): number {
  return Math.min(80, width * 0.25);
}

/**
 * 손을 뗐을 때 이동 방향. +1 = 다음 탭(왼쪽으로 밂), -1 = 이전 탭(오른쪽으로 밂), 0 = 그대로.
 * 끝까지 가로가 세로보다 분명히 커야 한다(중간에 대각선으로 흘러내린 손짓은 버린다).
 */
export function swipeDirection(dx: number, dy: number, ms: number, width: number): -1 | 0 | 1 {
  const ax = Math.abs(dx);
  if (ax <= Math.abs(dy) * LOCK_RATIO) return 0;
  const far = ax >= commitDistance(width);
  const flick = ax >= FLICK_MIN_PX && ms > 0 && ax / ms >= FLICK_PX_PER_MS;
  if (!far && !flick) return 0;
  return dx < 0 ? 1 : -1;
}

/** 보이는 탭 순서에서 dir 만큼 옮긴 탭. 끝에서 더 넘기면 null(순환하지 않는다). */
export function stepTab<T>(tabs: readonly T[], current: T, dir: -1 | 1): T | null {
  const i = tabs.indexOf(current);
  if (i < 0) return null;
  const j = i + dir;
  return j >= 0 && j < tabs.length ? tabs[j] : null;
}

/** 손가락을 따라 피드를 옮길 거리. 살짝만 따라가고, 더 갈 탭이 없으면 더 무겁게 버틴다. */
export function dragOffset(dx: number, canMove: boolean): number {
  const k = canMove ? 0.35 : 0.12;
  const max = canMove ? 96 : 32;
  return Math.max(-max, Math.min(max, dx * k));
}
