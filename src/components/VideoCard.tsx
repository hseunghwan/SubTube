/* eslint-disable @next/next/no-img-element -- i.ytimg.com 썸네일을 그대로 쓴다 */
import Link from "next/link";
import { formatDuration, formatViews, timeAgo } from "@/lib/format";
import type { Video } from "@/lib/types";
import Thumbnail from "./Thumbnail";
import VideoMenu from "./VideoMenu";

// globals.css .rich-grid: 656px 이하는 한 줄 전체, 그 위는 310~400px 칸.
const CARD_SIZES = "auto, (max-width: 656px) 100vw, 400px";

type Props = { video: Video; avatar?: string; onOpen: (v: Video, e: React.MouseEvent) => void };

export function ThumbBadge({ video }: { video: Video }) {
  const duration = formatDuration(video.durationSec);
  if (video.isLive) return <span className="badge badge-live">실시간</span>;
  if (video.isShort) return <span className="badge">Shorts</span>;
  return duration ? <span className="badge">{duration}</span> : null;
}

export default function VideoCard({ video, avatar, onOpen }: Props) {
  const sub = [formatViews(video.views), timeAgo(video.publishedAt)].filter(Boolean).join(" • ");
  const href = `/watch?v=${video.id}`;
  return (
    <div className="rich-item" data-vid={video.id}>
      <Link href={href} className="thumb" onClick={(e) => onOpen(video, e)} tabIndex={-1} aria-hidden>
        <Thumbnail src={video.thumbnail} sizes={CARD_SIZES} />
        <ThumbBadge video={video} />
      </Link>
      <div className="details">
        {avatar ? <img className="avatar" src={avatar} alt="" loading="lazy" /> : <span className="avatar" />}
        <div className="meta">
          <h3 className="video-title">
            <Link href={href} onClick={(e) => onOpen(video, e)} title={video.title}>
              {video.title}
            </Link>
          </h3>
          <div className="byline">{video.channelTitle}</div>
          <div className="byline">{sub}</div>
        </div>
        <VideoMenu video={video} />
      </div>
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="rich-item skeleton" aria-hidden>
      <div className="thumb" />
      <div className="details">
        <span className="avatar" />
        <div className="meta" style={{ flex: 1 }}>
          <div className="sk-line" style={{ width: "90%" }} />
          <div className="sk-line" style={{ width: "60%" }} />
        </div>
      </div>
    </div>
  );
}
