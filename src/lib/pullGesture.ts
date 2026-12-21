/**
 * 당겨서 새로고침 제스처의 계산만 모은다(DOM 없음). 터치 처리는 components/PullToRefresh.tsx.
 * 가로 스와이프(필터 탭 이동)와 겹치지 않게, 손가락이 SLOP 만큼 움직였을 때 한 번만 방향을 정한다.
 */

/** 이만큼 움직이기 전에는 방향을 정하지 않는다(px). */
export const SLOP = 8;
/** 표시기가 내려올 수 있는 최대 거리(px). */
export const MAX_PULL = 128;
/** 표시기가 이만큼 내려온 상태에서 놓으면 새로고침한다(px). 손가락으로는 약 89px. */
export const THRESHOLD = 64;

export type Axis = "pending" | "pull" | "none";

/** 아래로, 그리고 가로보다 확실히 세로로 움직였을 때만 당김으로 본다. */
export function decideAxis(dx: number, dy: number): Axis {
  if (Math.hypot(dx, dy) < SLOP) return "pending";
  return dy > 0 && dy > Math.abs(dx) * 1.2 ? "pull" : "none";
}

/** 손가락 이동량을 고무줄처럼 줄여 표시기 거리로 바꾼다. MAX_PULL 에 가까워질수록 덜 움직인다. */
export function pullDistance(dy: number): number {
  if (dy <= 0) return 0;
  return MAX_PULL * (1 - Math.exp(-dy / MAX_PULL));
}

export function shouldRefresh(distance: number): boolean {
  return distance >= THRESHOLD;
}
