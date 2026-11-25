/* eslint-disable @next/next/no-img-element -- i.ytimg.com 썸네일을 그대로 쓴다 */
import { formatDuration, formatViews, timeAgo } from "@/lib/format";
import type { Video } from "@/lib/types";

type Props = { video: Video; avatar?: string; onOpen: (v: Video) => void };

export default function VideoCard({ video, avatar, onOpen }: Props) {
  const duration = formatDuration(video.durationSec);
  const sub = [formatViews(video.views), timeAgo(video.publishedAt)].filter(Boolean).join(" · ");
  return (
    <button className="card" onClick={() => onOpen(video)} title={video.title}>
      <div className="thumb">
        <img src={video.thumbnail} alt="" loading="lazy" />
        {video.isLive ? (
          <span className="badge badge-live">LIVE</span>
        ) : video.isShort ? (
          <span className="badge">Shorts</span>
        ) : duration ? (
          <span className="badge">{duration}</span>
        ) : null}
      </div>
      <div className="meta">
        {avatar ? <img className="avatar" src={avatar} alt="" loading="lazy" /> : <span className="avatar" />}
        <div className="meta-text">
          <h3 className="title">{video.title}</h3>
          <div className="sub">{video.channelTitle}</div>
          <div className="sub">{sub}</div>
        </div>
      </div>
    </button>
  );
}

export function SkeletonCard() {
  return (
    <div className="card skeleton" aria-hidden>
      <div className="thumb" />
      <div className="meta">
        <span className="avatar" />
        <div className="meta-text" style={{ flex: 1 }}>
          <div className="sk-line" style={{ width: "90%" }} />
          <div className="sk-line" style={{ width: "60%" }} />
        </div>
      </div>
    </div>
  );
}
