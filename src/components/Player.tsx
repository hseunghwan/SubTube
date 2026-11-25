"use client";

import { useEffect } from "react";
import { formatViews, timeAgo } from "@/lib/format";
import type { Video } from "@/lib/types";

type Props = { video: Video; embedId: string; onClose: () => void };

export default function Player({ video, embedId, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  // youtube-nocookie.com 이 아니라 youtube.com 을 써야 브라우저의 YouTube 로그인(Premium)이 붙을 여지가 있다.
  const src = `https://www.youtube.com/embed/${embedId}?autoplay=1&rel=0&playsinline=1`;
  const watchUrl = `https://www.youtube.com/watch?v=${embedId}`;
  const sub = [video.channelTitle, formatViews(video.views), timeAgo(video.publishedAt)].filter(Boolean).join(" · ");

  return (
    <div className="player-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={video.title}>
      <div className="player" onClick={(e) => e.stopPropagation()}>
        <div className="player-frame">
          <iframe
            src={src}
            title={video.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
        <div className="player-info">
          <div>
            <h2>{video.title}</h2>
            <div className="sub">{sub}</div>
          </div>
          <div className="player-actions">
            <a className="btn" href={watchUrl} target="_blank" rel="noreferrer" onClick={onClose}>
              YouTube에서 열기 ↗
            </a>
            <button className="btn" onClick={onClose} aria-label="닫기">
              닫기 ✕
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
