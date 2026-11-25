"use client";

/* eslint-disable @next/next/no-img-element -- 댓글 작성자 아바타 원본 URL */
import { useEffect, useState } from "react";
import { getJson } from "@/lib/client";
import { formatViews, timeAgo } from "@/lib/format";
import { shareVideo, writeJson } from "@/lib/toast";
import type { Video } from "@/lib/types";
import { BookmarkIcon, PinIcon, ShareIcon, ThumbDownIcon, ThumbUpIcon } from "./Icons";
import { PlaylistSheet } from "./VideoMenu";

type Rating = "like" | "dislike" | "none";

const fmtCount = (n?: number) => (n === undefined ? "" : new Intl.NumberFormat("ko", { notation: "compact" }).format(n));

/** 제목 아래 메타 줄: 채널 · 좋아요 N개 · 조회수 · 시간 (YouTube 앱 시청 화면). */
export function useRating(id: string) {
  const [state, setState] = useState<{ rating: Rating; likeCount?: number; ready: boolean }>({ rating: "none", ready: false });
  useEffect(() => {
    if (!/^[\w-]{11}$/.test(id)) return;
    getJson<{ rating: Rating; likeCount?: number }>(`/api/rating?id=${id}`).then((r) => {
      if (r.ok) setState({ ...r.data, ready: true });
      else setState((s) => ({ ...s, ready: true }));
    });
  }, [id]);
  return [state, setState] as const;
}

export function WatchMeta({ video, likeCount }: { video: Video; likeCount?: number }) {
  return (
    <div className="watch-meta-line">
      {[video.channelTitle, likeCount !== undefined ? `좋아요 ${fmtCount(likeCount)}개` : "", formatViews(video.views), timeAgo(video.publishedAt)]
        .filter(Boolean)
        .join("  ")}
    </div>
  );
}

/**
 * 좋아요 | 싫어요 묶음 버튼 + 공유 + 저장. 모양은 YouTube 웹 segmented 버튼(ytSpecButtonShapeNextSegmentedStart/End:
 * 가운데 1px 구분선, 둥근 양끝). 누르면 아이콘이 채워지고 짧게 커졌다 돌아온다(YouTube 는 Rive 애니메이션 에셋을 쓰는데
 * 그 에셋은 가져오지 않고 같은 느낌만 CSS 로).
 */
export default function WatchActions({
  video,
  rating,
  setRating,
}: {
  video: Video;
  rating: { rating: Rating; likeCount?: number; ready: boolean };
  setRating: (f: (s: { rating: Rating; likeCount?: number; ready: boolean }) => { rating: Rating; likeCount?: number; ready: boolean }) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [pop, setPop] = useState<Rating | null>(null);
  const [sheet, setSheet] = useState(false);

  async function rate(next: Rating) {
    if (busy) return;
    const target = rating.rating === next ? "none" : next;
    const prev = rating;
    // 바로 반영하고, 실패하면 되돌린다.
    setRating((s) => ({
      ...s,
      rating: target,
      likeCount:
        s.likeCount === undefined ? undefined : s.likeCount + (target === "like" ? 1 : 0) - (s.rating === "like" ? 1 : 0),
    }));
    if (target !== "none") setPop(target);
    setBusy(true);
    const r = await writeJson<{ rating: Rating }>("/api/rating", "POST", { id: video.id, rating: target });
    setBusy(false);
    if (!r) setRating(() => prev);
  }

  return (
    <>
      <div className="seg-btn" role="group" aria-label="평가">
        <button
          type="button"
          className={`seg-start${pop === "like" ? " pop" : ""}`}
          aria-pressed={rating.rating === "like"}
          aria-label="좋아요"
          onClick={() => rate("like")}
          onAnimationEnd={() => setPop(null)}
          disabled={!rating.ready}
        >
          <ThumbUpIcon filled={rating.rating === "like"} />
          {rating.likeCount !== undefined && <span>{fmtCount(rating.likeCount)}</span>}
        </button>
        <button
          type="button"
          className={`seg-end${pop === "dislike" ? " pop" : ""}`}
          aria-pressed={rating.rating === "dislike"}
          aria-label="싫어요"
          onClick={() => rate("dislike")}
          onAnimationEnd={() => setPop(null)}
          disabled={!rating.ready}
        >
          <ThumbDownIcon filled={rating.rating === "dislike"} />
        </button>
      </div>
      <button type="button" className="pill-btn" onClick={() => shareVideo(video.id, video.title)}>
        <ShareIcon size={20} /> 공유
      </button>
      <button type="button" className="pill-btn" onClick={() => setSheet(true)}>
        <BookmarkIcon size={20} /> 저장
      </button>
      {sheet && <PlaylistSheet video={video} onClose={() => setSheet(false)} />}
    </>
  );
}

type Pinned = {
  author: string;
  authorAvatar: string;
  authorUrl?: string;
  text: string;
  likeCount: number;
  publishedAt: string;
  replyCount: number;
};

/** 채널 주인이 고정한 댓글만 보여 준다. 없으면 아무것도 그리지 않는다. */
export function PinnedComment({ video }: { video: Video }) {
  const [c, setC] = useState<Pinned | null>(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    getJson<{ comment: Pinned | null }>(`/api/pinned?video=${video.id}&channel=${video.channelId}`).then((r) => {
      if (r.ok) setC(r.data.comment);
    });
  }, [video.id, video.channelId]);
  if (!c) return null;
  const long = c.text.length > 220 || c.text.split("\n").length > 4;
  return (
    <section className="pinned" aria-label="고정 댓글">
      <img className="pinned-avatar" src={c.authorAvatar} alt="" referrerPolicy="no-referrer" />
      <div className="pinned-body">
        <div className="pinned-badge">
          <PinIcon size={16} /> {c.author}님이 고정함
        </div>
        <div className="pinned-head">
          <a href={c.authorUrl} target="_blank" rel="noreferrer" className="pinned-author">
            {c.author}
          </a>
          <span className="pinned-time">{timeAgo(c.publishedAt)}</span>
        </div>
        <div className={`pinned-text${expanded || !long ? " expanded" : ""}`}>{c.text}</div>
        {long && (
          <button type="button" className="pinned-more" onClick={() => setExpanded((x) => !x)}>
            {expanded ? "간략히" : "자세히 보기"}
          </button>
        )}
        <div className="pinned-foot">
          <ThumbUpIcon size={16} /> {c.likeCount > 0 ? fmtCount(c.likeCount) : ""}
          {c.replyCount > 0 && <span className="pinned-replies">답글 {c.replyCount}개</span>}
        </div>
      </div>
    </section>
  );
}
