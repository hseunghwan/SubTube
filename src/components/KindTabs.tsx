"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import type { FeedKind } from "@/lib/types";

/*
 * 피드 상단 종류 탭(동영상·Shorts·라이브·전체). YouTube 앱 상단 탭처럼 글자만 있는 탭 위로
 * 선택 표시 알약 하나가 미끄러져 옮겨 간다(.ktab-pill, left/width 전환). 가로 스와이프로 끄는 동안에는
 * Feed 가 pillRef 의 translate 를 바꿔 알약을 넘어갈 쪽으로 살짝 끌어 둔다.
 */
export default function KindTabs({
  tabs,
  kind,
  onSelect,
  pillRef,
}: {
  tabs: { kind: FeedKind; label: string }[];
  kind: FeedKind;
  onSelect: (k: FeedKind) => void;
  pillRef: RefObject<HTMLSpanElement | null>;
}) {
  const btns = useRef(new Map<FeedKind, HTMLButtonElement>());
  const placed = useRef(false);

  useLayoutEffect(() => {
    const pill = pillRef.current;
    const box = pill?.parentElement;
    if (!pill || !box) return;
    const place = () => {
      const b = btns.current.get(kind);
      if (!b) return;
      // 처음 자리 잡을 때는 미끄러지지 않고 바로 놓는다.
      if (!placed.current) pill.style.transition = "none";
      pill.style.left = `${b.offsetLeft}px`;
      pill.style.width = `${b.offsetWidth}px`;
      pill.style.opacity = "1";
      if (!placed.current) {
        void pill.offsetWidth;
        pill.style.transition = "";
        placed.current = true;
      }
      // 칩 바가 넘쳐 가로로 스크롤되면 선택한 탭이 보이게 따라간다.
      if (box.scrollWidth > box.clientWidth) {
        const l = b.offsetLeft - 24;
        const r = b.offsetLeft + b.offsetWidth + 24 - box.clientWidth;
        if (l < box.scrollLeft) box.scrollTo({ left: l, behavior: "smooth" });
        else if (r > box.scrollLeft) box.scrollTo({ left: r, behavior: "smooth" });
      }
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(box);
    return () => ro.disconnect();
  }, [kind, tabs, pillRef]);

  return (
    <>
      <span ref={pillRef} className="ktab-pill" aria-hidden />
      {tabs.map((c) => (
        <button
          key={c.kind}
          ref={(el) => {
            if (el) btns.current.set(c.kind, el);
            else btns.current.delete(c.kind);
          }}
          className="ktab"
          aria-pressed={kind === c.kind}
          onClick={() => onSelect(c.kind)}
        >
          {c.label}
        </button>
      ))}
    </>
  );
}
