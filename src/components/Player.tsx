"use client";

import { useEffect } from "react";
import { formatViews, timeAgo } from "@/lib/format";
import type { Video } from "@/lib/types";
import EmbedFrame from "./EmbedFrame";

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

  const watchUrl = `https://www.youtube.com/watch?v=${embedId}`;
  const sub = [video.channelTitle, formatViews(video.views), timeAgo(video.publishedAt)].filter(Boolean).join(" · ");

  return (
    <div className="player-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={video.title}>
      <div className="player" onClick={(e) => e.stopPropagation()}>
        <div className="player-frame">
          <EmbedFrame id={embedId} title={video.title} />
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
