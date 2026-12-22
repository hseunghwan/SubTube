"use client";

/* eslint-disable @next/next/no-img-element -- 썸네일/아바타 원본 URL 사용 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { compactCount, compactNumber, formatDate, formatViews, timeAgo } from "@/lib/format";
import { getLocale, tCount, useT } from "@/lib/i18n";
import type { Video } from "@/lib/types";
import { MOCK_PLAYBACK_VIDEO_ID } from "@/lib/mock";
import { useData } from "./DataProvider";
import { CloseIcon, NewTabIcon } from "./Icons";
import { usePlayer, usePullToCollapse } from "./MiniPlayer";
import Thumbnail from "./Thumbnail";
import { ThumbBadge } from "./VideoCard";
import VideoMeta from "./VideoMeta";
import WatchActions, { OpenInYouTube, PinnedComment, WatchMeta, useRating } from "./WatchActions";

// globals.css .compact-thumb: 1016px 이하 168px, 그 위 248px.
const COMPACT_SIZES = "auto, (max-width: 1016px) 168px, 248px";

// 좁은 화면(globals.css 656px 구간)은 YouTube 모바일 시청 화면 모양으로 그린다.
const NARROW = "(max-width: 656px)";
function subscribeNarrow(cb: () => void) {
  const m = matchMedia(NARROW);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
function useNarrow() {
  return useSyncExternalStore(subscribeNarrow, () => matchMedia(NARROW).matches, () => false);
}

/** 시청 화면에서는 상태 표시줄을 영상과 같은 검은색으로(YouTube 앱처럼). 설치한 PWA 의 상태 표시줄이 theme-color 를 따른다. */
function useBlackStatusBar(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    const prev = meta.content;
    meta.content = "#000000";
    return () => {
      meta.content = prev;
    };
  }, [on]);
}

export default function Watch({ id, start }: { id: string | null; start?: number }) {
  const { feed, channels, status } = useData();
  const [expanded, setExpanded] = useState(false);
  const [onlyChannel, setOnlyChannel] = useState(false);
  const t = useT();
  const videos = useMemo(() => (feed.kind === "ready" ? feed.videos : []), [feed]);
  const video = videos.find((v) => v.id === id);
  const [rating, setRating] = useRating(status?.mode === "mock" ? "" : (id ?? ""), video?.likes);
  const avatar = channels.find((c) => c.id === video?.channelId)?.thumbnail;
  const embedId = status?.mode === "mock" ? MOCK_PLAYBACK_VIDEO_ID : id;
  const { open, setMeta, registerSlot } = usePlayer();
  const watchRef = useRef<HTMLDivElement>(null);
  usePullToCollapse(watchRef);
  const narrow = useNarrow();
  useBlackStatusBar(narrow);
  const [sheet, setSheet] = useState(false);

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
          (!onlyChannel || v.channelId === video?.channelId),
      ),
    [videos, id, onlyChannel, video?.channelId],
  );

  const metaTitle = video?.title ?? (feed.kind === "loading" ? "" : t("watch.notInFeed"));
  useEffect(() => {
    if (id) setMeta(id, { title: metaTitle, channelTitle: video?.channelTitle });
  }, [id, metaTitle, video?.channelTitle, setMeta]);

  if (!id || !embedId) {
    return (
      <div className="empty">
        <h2>{t("watch.noId")}</h2>
        <Link className="pill-btn dark" href="/">
          {t("watch.backToFeed")}
        </Link>
      </div>
    );
  }

  const title = metaTitle;
  const watchUrl = `https://www.youtube.com/watch?v=${embedId}`;

  return (
    <div className="watch" ref={watchRef}>
      <div className="watch-primary">
        <div className="player" ref={registerSlot} />
        {narrow ? (
          <div className="watch-meta wm">
            <div
              className="wm-head"
              role={video ? "button" : undefined}
              tabIndex={video ? 0 : undefined}
              aria-haspopup={video ? "dialog" : undefined}
              onClick={() => video && setSheet(true)}
              onKeyDown={(e) => {
                if (video && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  setSheet(true);
                }
              }}
            >
              <h1 className="wm-title">{title}</h1>
              {video && (
                <div className="wm-sub">
                  <span className="wm-sub-text">
                    {[
                      video.channelTitle,
                      rating.likeCount !== undefined ? tCount("watch.likes", rating.likeCount, { n: compactCount(rating.likeCount) }) : "",
                      formatViews(video.views),
                      timeAgo(video.publishedAt),
                    ]
                      .filter(Boolean)
                      .map((x, i) => (
                        <span key={i}>{x}</span>
                      ))}
                  </span>
                  <span className="wm-more">{t("watch.more")}</span>
                </div>
              )}
            </div>
            <div className="wm-bar">
              <div className="wm-owner">
                {avatar ? <img className="wm-avatar" src={avatar} alt="" /> : <span className="wm-avatar" />}
                <span className="wm-owner-name">{video?.channelTitle}</span>
              </div>
              <div className="wm-actions">
                {video && status?.mode !== "mock" && <WatchActions video={video} rating={rating} setRating={setRating} compact />}
                <OpenInYouTube href={watchUrl} />
              </div>
            </div>
            {video && status?.mode !== "mock" && (
              <PinnedComment video={video} onTap={!!status?.quotaOptions?.includes("pinned-on-tap")} card />
            )}
            {sheet && video && <DescriptionSheet video={video} avatar={avatar} likeCount={rating.likeCount} onClose={() => setSheet(false)} />}
          </div>
        ) : (
        <div className="watch-meta">
          <h1 className="watch-title">{title}</h1>
          {video && <WatchMeta video={video} likeCount={rating.likeCount} />}
          <div className="watch-row">
            <div className="owner">
              {avatar ? <img className="owner-avatar" src={avatar} alt="" /> : <span className="owner-avatar" />}
              <div className="owner-text">
                <div className="owner-name">{video?.channelTitle}</div>
                <div className="owner-sub">{video ? t("watch.uploaded", { time: timeAgo(video.publishedAt) }) : ""}</div>
              </div>
            </div>
            <div className="watch-actions">
              {video && status?.mode !== "mock" && <WatchActions video={video} rating={rating} setRating={setRating} />}
              <a className="pill-btn" href={watchUrl} target="_blank" rel="noreferrer">
                <NewTabIcon size={20} /> {t("watch.openInYouTube")}
              </a>
            </div>
          </div>
          {video && (
            <div
              className={`description${expanded || !video.description ? " expanded" : ""}`}
              onClick={() => setExpanded(true)}
              role={expanded || !video.description ? undefined : "button"}
            >
              <div className="desc-info">
                {[formatViews(video.views), timeAgo(video.publishedAt), formatDate(video.publishedAt)]
                  .filter(Boolean)
                  .join("  ")}
              </div>
              {video.description && (
                <>
                  <div className="desc-text">{video.description}</div>
                  <button
                    className="desc-more"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpanded((x) => !x);
                    }}
                  >
                    {expanded ? t("watch.showLess") : t("watch.more")}
                  </button>
                </>
              )}
            </div>
          )}
          {video && status?.mode !== "mock" && (
            <PinnedComment video={video} onTap={!!status?.quotaOptions?.includes("pinned-on-tap")} />
          )}
        </div>
        )}
      </div>
      <div className="watch-secondary">
        <div className="chips">
          <button className="chip" aria-pressed={!onlyChannel} onClick={() => setOnlyChannel(false)}>
            {t("watch.all")}
          </button>
          {video && (
            <button className="chip" aria-pressed={onlyChannel} onClick={() => setOnlyChannel(true)}>
              {t("watch.fromChannel")}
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
              <VideoMeta video={v} className="compact-sub" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

/**
 * 좁은 화면 설명 시트: 제목이나 '더 보기'를 누르면 영상 아래를 덮는다(m.youtube.com ytm-engagement-panel 의 설명 패널:
 * 영상 바로 아래부터 화면 끝까지, 위 모서리 12px, 끌기 막대 40×4, 제목 20/28 600 + 닫기 40px,
 * 채널 24px 아바타 + 14/20 500, 숫자 칸 18/24 600 + 이름 12/18 500). SubTube 가 가진 정보만 보인다.
 */
function DescriptionSheet({ video, avatar, likeCount, onClose }: { video: Video; avatar?: string; likeCount?: number; onClose: () => void }) {
  const t = useT();
  const [top] = useState(() => document.querySelector(".watch .player")?.getBoundingClientRect().bottom ?? 0);
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(() => {
    dialogRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  const d = new Date(video.publishedAt);
  const l = getLocale();
  const facts = [
    likeCount !== undefined ? { value: compactNumber(likeCount), label: t("watch.factLikes") } : null,
    video.views !== undefined ? { value: compactNumber(video.views), label: t("watch.factViews") } : null,
    { value: d.toLocaleDateString(l, { month: "short", day: "numeric" }), label: d.toLocaleDateString(l, { year: "numeric" }) },
  ].filter((x) => x !== null);
  return createPortal(
    <div className="desc-sheet-layer" style={{ top }} onClick={onClose}>
      <section ref={dialogRef} tabIndex={-1} className="desc-sheet" role="dialog" aria-modal="true" aria-label={t("watch.description")} onClick={(e) => e.stopPropagation()}>
        <div className="desc-sheet-grip" aria-hidden />
        <div className="desc-sheet-scroll">
          <div className="desc-sheet-head">
            <h2>{video.title}</h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label={t("watch.closeDescription")}>
              <CloseIcon />
            </button>
          </div>
          <div className="desc-sheet-channel">
            {avatar ? <img src={avatar} alt="" /> : <span />}
            <span>{video.channelTitle}</span>
          </div>
          <div className="desc-sheet-facts">
            {facts.map((f) => (
              <div key={f.label} className="desc-sheet-fact">
                <span className="desc-sheet-fact-value">{f.value}</span>
                <span className="desc-sheet-fact-label">{f.label}</span>
              </div>
            ))}
          </div>
          {video.description && <div className="desc-sheet-text">{video.description}</div>}
        </div>
      </section>
    </div>,
    document.body,
  );
}
