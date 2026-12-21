"use client";

/* eslint-disable @next/next/no-img-element -- 썸네일/아바타 원본 URL 사용 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatViews, timeAgo } from "@/lib/format";
import { MOCK_PLAYBACK_VIDEO_ID } from "@/lib/mock";
import { useData } from "./DataProvider";
import { NewTabIcon } from "./Icons";
import { usePlayer, usePullToCollapse } from "./MiniPlayer";
import Thumbnail from "./Thumbnail";
import { ThumbBadge } from "./VideoCard";
import WatchActions, { PinnedComment, WatchMeta, useRating } from "./WatchActions";

// globals.css .compact-thumb: 1016px 이하 168px, 그 위 248px.
const COMPACT_SIZES = "auto, (max-width: 1016px) 168px, 248px";

export default function Watch({ id, start }: { id: string | null; start?: number }) {
  const { feed, channels, status, settings } = useData();
  const [expanded, setExpanded] = useState(false);
  const [onlyChannel, setOnlyChannel] = useState(false);
  const videos = useMemo(() => (feed.kind === "ready" ? feed.videos : []), [feed]);
  const video = videos.find((v) => v.id === id);
  const [rating, setRating] = useRating(status?.mode === "mock" ? "" : (id ?? ""), video?.likes);
  const avatar = channels.find((c) => c.id === video?.channelId)?.thumbnail;
  const embedId = status?.mode === "mock" ? MOCK_PLAYBACK_VIDEO_ID : id;
  const { open, setMeta, registerSlot } = usePlayer();
  const watchRef = useRef<HTMLDivElement>(null);
  usePullToCollapse(watchRef);

  // 플레이어(iframe)는 레이아웃에 하나만 있고, 이 화면의 .player 자리 위에 겹쳐 그려진다.
  // 미니 플레이어에서 같은 영상을 펼치면 다시 로드하지 않고 이어서 재생한다.
  useEffect(() => {
    if (id && embedId) open({ id, embedId, start });
  }, [id, embedId, start, open]);

  const upNext = useMemo(
    () =>
      videos.filter(
        (v) =>
          v.id !== id &&
          (!settings.hideShorts || !v.isShort) &&
          (!onlyChannel || v.channelId === video?.channelId),
      ),
    [videos, id, settings.hideShorts, onlyChannel, video?.channelId],
  );

  const metaTitle = video?.title ?? (feed.kind === "loading" ? "" : "피드에 없는 영상");
  useEffect(() => {
    if (id) setMeta(id, { title: metaTitle, channelTitle: video?.channelTitle });
  }, [id, metaTitle, video?.channelTitle, setMeta]);

  if (!id || !embedId) {
    return <div className="empty"><h2>영상 ID가 없습니다</h2></div>;
  }

  const title = metaTitle;
  const watchUrl = `https://www.youtube.com/watch?v=${embedId}`;

  return (
    <div className="watch" ref={watchRef}>
      <div className="watch-primary">
        <div className="player" ref={registerSlot} />
        <div className="watch-meta">
          <h1 className="watch-title">{title}</h1>
          {video && <WatchMeta video={video} likeCount={rating.likeCount} />}
          <div className="watch-row">
            <div className="owner">
              {avatar ? <img className="owner-avatar" src={avatar} alt="" /> : <span className="owner-avatar" />}
              <div className="owner-text">
                <div className="owner-name">{video?.channelTitle}</div>
                <div className="owner-sub">{video ? timeAgo(video.publishedAt) + " 업로드" : ""}</div>
              </div>
            </div>
            <div className="watch-actions">
              {video && status?.mode !== "mock" && <WatchActions video={video} rating={rating} setRating={setRating} />}
              <a className="pill-btn" href={watchUrl} target="_blank" rel="noreferrer">
                <NewTabIcon size={20} /> YouTube에서 열기
              </a>
            </div>
          </div>
          {video && (
            <div
              className={`description${expanded ? " expanded" : ""}`}
              onClick={() => setExpanded(true)}
              role={expanded ? undefined : "button"}
            >
              <div className="desc-info">
                {[formatViews(video.views), timeAgo(video.publishedAt), new Date(video.publishedAt).toLocaleDateString("ko")]
                  .filter(Boolean)
                  .join("  ")}
              </div>
              <div className="desc-text">{video.description || "설명이 없습니다."}</div>
              <button
                className="desc-more"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded((x) => !x);
                }}
              >
                {expanded ? "간략히" : "...더보기"}
              </button>
            </div>
          )}
          {video && status?.mode !== "mock" && (
            <PinnedComment video={video} onTap={!!status?.quotaOptions?.includes("pinned-on-tap")} />
          )}
        </div>
      </div>
      <div className="watch-secondary">
        <div className="chips">
          <button className="chip" aria-pressed={!onlyChannel} onClick={() => setOnlyChannel(false)}>
            모두
          </button>
          {video && (
            <button className="chip" aria-pressed={onlyChannel} onClick={() => setOnlyChannel(true)}>
              {video.channelTitle} 제공
            </button>
          )}
        </div>
        {upNext.slice(0, 40).map((v) => (
          <Link key={v.id} href={`/watch?v=${v.id}`} className="compact">
            <div className="compact-thumb">
              <Thumbnail src={v.thumbnail} sizes={COMPACT_SIZES} />
              <ThumbBadge video={v} />
            </div>
            <div className="compact-meta">
              <h3>{v.title}</h3>
              <div className="compact-sub">{v.channelTitle}</div>
              <div className="compact-sub">{[formatViews(v.views), timeAgo(v.publishedAt)].filter(Boolean).join(" • ")}</div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
