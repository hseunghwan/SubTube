"use client";

import { useEffect, useRef, type RefObject } from "react";
import { dragOffset, inEdge, lockAxis, stepTab, swipeDirection, type Axis } from "@/lib/swipeTabs";

// 여기서 시작한 터치는 스와이프로 보지 않는다: 칩 바, 플레이어·미니 플레이어, 시크바, 메뉴·시트, 입력칸.
const BLOCKED = [
  "[data-no-swipe]",
  ".chip-bar",
  ".mp",
  "[role=slider]",
  "input[type=range]",
  "input",
  "textarea",
  "[role=menu]",
  "[role=dialog]",
  ".vmenu-scrim",
  ".sheet-layer",
].join(",");

// 이게 떠 있으면 어디서 시작했든 스와이프하지 않는다(열린 메뉴·시트·서랍·검색, 펼친 플레이어).
const OVERLAYS = [".vmenu-pop", ".sheet-layer", ".drawer-layer.open", ".m-search.open", ".masthead .menu", ".mp-full"].join(",");

const SETTLE_MS = 200;

function scrollsX(el: Element | null, root: Element): boolean {
  for (let n = el; n && n !== root; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 1) {
      const ox = getComputedStyle(n).overflowX;
      if (ox === "auto" || ox === "scroll") return true;
    }
  }
  return false;
}

function blocked(target: EventTarget | null, root: Element): boolean {
  const el = target instanceof Element ? target : null;
  if (!el || !root.contains(el)) return true;
  if (el.closest(BLOCKED)) return true;
  if (document.querySelector(OVERLAYS)) return true;
  return scrollsX(el, root);
}

/**
 * root 안에서 가로로 스와이프하면 tabs 순서대로 다음/이전 탭으로 onChange 를 부른다.
 * 끄는 동안 content 를 손가락을 따라 살짝 옮기고(onDrag 로 같은 거리를 알린다), 바뀌면 새 내용이 미는 쪽에서 들어온다.
 */
export function useSwipeTabs<T>(
  rootRef: RefObject<HTMLElement | null>,
  contentRef: RefObject<HTMLElement | null>,
  tabs: readonly T[],
  current: T,
  onChange: (t: T) => void,
  enabled: boolean,
  onDrag?: (offset: number) => void,
) {
  const state = useRef({ tabs, current, onChange, onDrag });
  useEffect(() => {
    state.current = { tabs, current, onChange, onDrag };
  });

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !enabled) return;
    let tracking = false;
    let axis: Axis = "pending";
    let x0 = 0;
    let y0 = 0;
    let t0 = 0;
    let settle = 0;

    const content = () => contentRef.current;
    const setStyle = (transform: string, opacity: string, transition: string) => {
      const c = content();
      if (!c) return;
      c.style.transition = transition;
      c.style.transform = transform;
      c.style.opacity = opacity;
    };
    const clearSoon = () => {
      window.clearTimeout(settle);
      settle = window.setTimeout(() => setStyle("", "", ""), SETTLE_MS + 20);
    };
    const snapBack = () => {
      state.current.onDrag?.(0);
      setStyle("translateX(0)", "", `transform ${SETTLE_MS}ms ease-out`);
      clearSoon();
    };

    const onStart = (e: TouchEvent) => {
      tracking = false;
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      if (inEdge(t.clientX, window.innerWidth) || blocked(e.target, root)) return;
      tracking = true;
      axis = "pending";
      x0 = t.clientX;
      y0 = t.clientY;
      t0 = e.timeStamp;
    };

    const onMove = (e: TouchEvent) => {
      if (!tracking) return;
      if (e.touches.length !== 1) {
        tracking = false;
        if (axis === "x") snapBack();
        return;
      }
      const t = e.touches[0];
      const dx = t.clientX - x0;
      const dy = t.clientY - y0;
      if (axis === "pending") {
        axis = lockAxis(dx, dy);
        if (axis === "y") {
          tracking = false;
          return;
        }
        if (axis === "pending") return;
        window.clearTimeout(settle);
      }
      // 가로로 잡힌 뒤에는 페이지가 위아래로 흔들리지 않게 막는다.
      if (e.cancelable) e.preventDefault();
      const { tabs, current } = state.current;
      const can = stepTab(tabs, current, dx < 0 ? 1 : -1) !== null;
      const offset = dragOffset(dx, can);
      setStyle(`translateX(${offset}px)`, "", "none");
      // 더 갈 탭이 없으면 피드만 버티고 선택 표시는 그대로 둔다.
      state.current.onDrag?.(can ? offset : 0);
    };

    const onEnd = (e: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      if (axis !== "x") return;
      const t = e.changedTouches[0];
      const dir = t ? swipeDirection(t.clientX - x0, t.clientY - y0, e.timeStamp - t0, window.innerWidth) : 0;
      const { tabs, current, onChange } = state.current;
      const next = dir === 0 ? null : stepTab(tabs, current, dir);
      if (next === null) return snapBack();
      state.current.onDrag?.(0);
      onChange(next);
      // 새 탭 내용이 민 쪽에서 들어온다.
      setStyle(`translateX(${dir * 32}px)`, "0.4", "none");
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          setStyle("translateX(0)", "1", `transform ${SETTLE_MS}ms ease-out, opacity ${SETTLE_MS}ms ease-out`),
        ),
      );
      clearSoon();
    };

    const onCancel = () => {
      if (tracking && axis === "x") snapBack();
      tracking = false;
    };

    root.addEventListener("touchstart", onStart, { passive: true });
    root.addEventListener("touchmove", onMove, { passive: false });
    root.addEventListener("touchend", onEnd, { passive: true });
    root.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      root.removeEventListener("touchstart", onStart);
      root.removeEventListener("touchmove", onMove);
      root.removeEventListener("touchend", onEnd);
      root.removeEventListener("touchcancel", onCancel);
      window.clearTimeout(settle);
      setStyle("", "", "");
    };
  }, [rootRef, contentRef, enabled]);
}
