"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { decideAxis, pullDistance, shouldRefresh, THRESHOLD, type Axis } from "@/lib/pullGesture";

// 이 위에서 시작한 터치는 당김으로 보지 않는다(플레이어, 메뉴, 시트, 드로어).
const BLOCK_TARGET = '.mp, [role="menu"], [role="dialog"], .vmenu-scrim, .sheet-layer, .drawer-layer';
// 이 중 하나라도 열려 있으면 어디서 당겨도 무시한다.
const OPEN_OVERLAY = ".vmenu-pop, .sheet-layer, .menu, .drawer-layer.open, .m-search.open, .mp-full";

type Track = { x: number; y: number; axis: Axis; dist: number };

/**
 * 피드 맨 위에서 아래로 당기면 YouTube 앱처럼 작은 원형 표시기가 내려오고, 충분히 당겼다 놓으면 onRefresh 를 부른다.
 * 당기는 동안의 상태를 이 컴포넌트만 들고 있어 피드 목록은 다시 그려지지 않는다.
 * 가로 스와이프는 decideAxis 가 "none" 으로 넘기므로 다른 제스처 처리와 겹치지 않는다.
 */
export default function PullToRefresh({ onRefresh, enabled }: { onRefresh: () => Promise<unknown>; enabled: boolean }) {
  const t = useT();
  const [dist, setDist] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const live = useRef({ onRefresh, enabled, busy });
  useEffect(() => {
    live.current = { onRefresh, enabled, busy };
  });

  useEffect(() => {
    let track: Track | null = null;

    const reset = () => {
      track = null;
      setDragging(false);
      setDist(0);
    };

    const onStart = (e: TouchEvent) => {
      track = null;
      const { enabled, busy } = live.current;
      if (!enabled || busy || e.touches.length !== 1 || window.scrollY > 0) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest(BLOCK_TARGET) || document.querySelector(OPEN_OVERLAY)) return;
      if (document.body.style.overflow === "hidden") return;
      track = { x: e.touches[0].clientX, y: e.touches[0].clientY, axis: "pending", dist: 0 };
    };

    const onMove = (e: TouchEvent) => {
      if (!track) return;
      if (e.touches.length !== 1) return reset();
      const dx = e.touches[0].clientX - track.x;
      const dy = e.touches[0].clientY - track.y;
      if (track.axis === "pending") {
        track.axis = decideAxis(dx, dy);
        if (track.axis === "none") {
          track = null;
          return;
        }
        if (track.axis === "pending") return;
        setDragging(true);
      }
      if (window.scrollY > 0) return reset();
      if (e.cancelable) e.preventDefault();
      track.dist = pullDistance(dy);
      setDist(track.dist);
    };

    const onEnd = () => {
      if (!track) return;
      const go = track.axis === "pull" && shouldRefresh(track.dist);
      track = null;
      setDragging(false);
      if (!go || live.current.busy) return setDist(0);
      setDist(THRESHOLD);
      setBusy(true);
      live.current.busy = true;
      live.current
        .onRefresh()
        .catch(() => undefined)
        .finally(() => {
          setBusy(false);
          setDist(0);
        });
    };

    const onCancel = () => track && reset();

    window.addEventListener("touchstart", onStart, { passive: true });
    // 당기는 동안 브라우저 기본 동작(스크롤·오버스크롤)을 막아야 하므로 passive 가 아니다.
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onCancel);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onCancel);
    };
  }, []);

  const progress = Math.min(1, dist / THRESHOLD);
  const shown = dist > 0 || busy;
  return (
    <div
      className={`ptr${dragging ? " ptr-dragging" : ""}${busy ? " ptr-busy" : ""}`}
      style={{ transform: `translate(-50%, ${dist}px)`, opacity: shown ? Math.max(progress, 0.3) : 0 }}
      role={busy ? "status" : undefined}
      aria-label={busy ? t("feed.refreshing") : undefined}
      aria-hidden={!busy}
    >
      <svg className="ptr-ring" viewBox="0 0 24 24" style={busy ? undefined : { transform: `rotate(${progress * 270}deg)` }}>
        <circle cx="12" cy="12" r="8" pathLength={100} strokeDasharray={`${busy ? 75 : progress * 75} 100`} />
      </svg>
    </div>
  );
}
