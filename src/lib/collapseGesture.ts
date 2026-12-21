// 좁은 화면 시청 화면을 아래로 끌어 미니 플레이어로 접는 손짓의 판단과 모양.
// 값은 YouTube Android 앱 화면 녹화(2026-12, 120fps)를 프레임 단위로 읽어 맞췄다(docs/design-notes.md).
//   - 영상은 손가락을 따라 그대로 내려가고, 화면 높이 60%쯤 끌면 폭이 절반까지 줄어든다.
//   - 영상 아래 내용은 화면 높이 25%쯤 끌면 다 사라진다.
//   - 놓았을 때 충분히 끌었거나 빠르게 내렸으면 미니 플레이어로, 아니면 제자리로 돌아간다(약 200ms).

/** 손짓으로 보기 시작하는 거리(px). 이보다 덜 움직이면 누름이다. */
export const SLOP = 8;
/** 놓을 때 이만큼(화면 높이 비율) 넘게 끌었으면 접는다. */
export const COLLAPSE_RATIO = 0.2;
/** 놓기 직전 속도가 이보다 빠르면(px/ms, 아래 방향) 거리가 모자라도 접는다. */
export const COLLAPSE_VELOCITY = 0.5;
/** 제자리로 돌아가는 시간(ms) */
export const SNAP_BACK_MS = 200;

const SHRINK_RATIO = 0.6;
const MIN_SCALE = 0.5;
const FADE_RATIO = 0.25;

export type Axis = "down" | "other" | null;

/** 처음 SLOP 을 넘을 때 한 번 정한다. 아래로 더 많이 움직였으면 접기, 아니면 다른 손짓(가로 스와이프·위로 스크롤)에 넘긴다. */
export function decideAxis(dx: number, dy: number): Axis {
  if (Math.hypot(dx, dy) < SLOP) return null;
  return dy > 0 && Math.abs(dx) <= dy ? "down" : "other";
}

/** 끄는 거리에 따른 영상 크기 배율과 아래 내용의 불투명도. */
export function dragLook(dy: number, viewportHeight: number): { scale: number; contentOpacity: number } {
  const d = Math.max(0, dy);
  const h = Math.max(1, viewportHeight);
  const p = Math.min(1, d / (h * SHRINK_RATIO));
  return { scale: 1 - (1 - MIN_SCALE) * p, contentOpacity: Math.max(0, 1 - d / (h * FADE_RATIO)) };
}

export function shouldCollapse(dy: number, viewportHeight: number, velocity: number): boolean {
  return dy > viewportHeight * COLLAPSE_RATIO || velocity > COLLAPSE_VELOCITY;
}

/** 최근 움직임으로 놓기 직전 속도(px/ms)를 잰다. 오래 멈췄다 놓으면 0 에 가깝다. */
export class VelocityTracker {
  private pts: { y: number; t: number }[] = [];
  private windowMs: number;
  constructor(windowMs = 100) {
    this.windowMs = windowMs;
  }
  add(y: number, t: number) {
    this.pts.push({ y, t });
    while (this.pts.length > 2 && t - this.pts[0].t > this.windowMs) this.pts.shift();
  }
  velocity(): number {
    if (this.pts.length < 2) return 0;
    const a = this.pts[0];
    const b = this.pts[this.pts.length - 1];
    return (b.y - a.y) / Math.max(1, b.t - a.t);
  }
}
