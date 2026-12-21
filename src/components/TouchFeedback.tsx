"use client";

import { useEffect } from "react";

/** 누름 효과를 받는 요소. CSS 의 .tf-host 규칙과 짝을 이룬다. */
const HOSTS =
  ".icon-btn, .circle-btn, .chip, .ktab, .pill-btn, .guide-entry, .mini-entry, .search-btn, .search-clear, a.guide-section-title";

/*
 * YouTube yt-touch-feedback-shape 동작(kevlar_base 번들):
 *   누르는 동안 .ytSpecTouchFeedbackShapeDown → fill opacity .1
 *   떼면 new KeyframeEffect(fill, [{offset:0, opacity:.1, easing:"cubic-bezier(0.05,0,0,1)"}, {offset:1, opacity:0}], {duration:400})
 */
export default function TouchFeedback() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let current: HTMLElement | null = null;

    function release() {
      const el = current;
      current = null;
      if (!el) return;
      el.classList.remove("tf-down");
      if (reduce.matches || typeof el.animate !== "function") return;
      try {
        el.animate([{ opacity: 0.1, easing: "cubic-bezier(0.05, 0, 0, 1)" }, { opacity: 0 }], {
          duration: 400,
          pseudoElement: "::after",
        });
      } catch {
        // pseudoElement 애니메이션을 지원하지 않는 브라우저는 바로 사라진다.
      }
    }

    function down(e: PointerEvent) {
      if (e.button !== 0) return;
      const el = (e.target as Element | null)?.closest<HTMLElement>(HOSTS);
      if (!el || (el as HTMLButtonElement).disabled) return;
      release();
      el.classList.add("tf-host", "tf-down");
      current = el;
    }

    document.addEventListener("pointerdown", down, { passive: true });
    document.addEventListener("pointerup", release, { passive: true });
    document.addEventListener("pointercancel", release, { passive: true });
    window.addEventListener("blur", release);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("pointerup", release);
      document.removeEventListener("pointercancel", release);
      window.removeEventListener("blur", release);
    };
  }, []);
  return null;
}
