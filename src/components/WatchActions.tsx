"use client";

/* eslint-disable @next/next/no-img-element -- 댓글 작성자 아바타 원본 URL */
import { useCallback, useEffect, useState } from "react";
import { getJson } from "@/lib/client";
import { compactCount, compactNumber, formatViews, timeAgo } from "@/lib/format";
import { tCount, useT } from "@/lib/i18n";
import { shareVideo, writeJson } from "@/lib/toast";
import type { Video } from "@/lib/types";
import { BookmarkIcon, NewTabIcon, PinIcon, ShareIcon, ThumbDownIcon, ThumbUpIcon } from "./Icons";
import { PlaylistSheet } from "./VideoMenu";

type Rating = "like" | "dislike" | "none";

const fmtCount = (n?: number) => (n === undefined ? "" : compactNumber(n));

/**
 * 내 평가와 좋아요 수. 서버가 YouTube 에서 받은 값을 쓰고, local-rating 옵션이면 서버는 SubTube 에서 누른 평가만 주므로
 * 좋아요 수는 피드가 받은 영상 정보(likes)를 쓴다.
 */
export function useRating(id: string, likes?: number) {
  const [state, setState] = useState<{ rating: Rating; likeCount?: number; ready: boolean }>({ rating: "none", ready: false });
  useEffect(() => {
    if (!/^[\w-]{11}$/.test(id)) return;
    getJson<{ rating: Rating; likeCount?: number }>(`/api/rating?id=${id}`).then((r) => {
      setState((s) => (r.ok ? { rating: r.data.rating, likeCount: r.data.likeCount ?? s.likeCount, ready: true } : { ...s, ready: true }));
    });
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 피드 영상 정보가 늦게 도착하면 좋아요 수를 채운다
    setState((s) => (s.likeCount === undefined && likes !== undefined ? { ...s, likeCount: likes } : s));
  }, [likes]);
  return [state, setState] as const;
}

export function WatchMeta({ video, likeCount }: { video: Video; likeCount?: number }) {
  useT();
  return (
    <div className="watch-meta-line">
      {[video.channelTitle, likeCount !== undefined ? tCount("watch.likes", likeCount, { n: compactCount(likeCount) }) : "", formatViews(video.views), timeAgo(video.publishedAt)]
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
  compact = false,
}: {
  video: Video;
  /** 좁은 화면: YouTube 모바일 시청 화면처럼 글자 없이 아이콘 버튼만(좋아요 수는 제목 아래 줄에 있다). */
  compact?: boolean;
  rating: { rating: Rating; likeCount?: number; ready: boolean };
  setRating: (f: (s: { rating: Rating; likeCount?: number; ready: boolean }) => { rating: Rating; likeCount?: number; ready: boolean }) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [pop, setPop] = useState<Rating | null>(null);
  const [sheet, setSheet] = useState(false);
  const t = useT();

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
    const r = await writeJson<{ rating: Rating }>("/api/rating", "POST", { id: video.id, rating: target }, "toast.rateFailed");
    setBusy(false);
    if (!r) setRating(() => prev);
  }

  if (compact) {
    return (
      <>
        <button
          type="button"
          className={`icon-btn wm-act${pop === "like" ? " pop" : ""}`}
          aria-pressed={rating.rating === "like"}
          aria-label={t("watch.like")}
          onClick={() => rate("like")}
          onAnimationEnd={() => setPop(null)}
          disabled={!rating.ready}
        >
          <ThumbUpIcon filled={rating.rating === "like"} />
        </button>
        <button
          type="button"
          className={`icon-btn wm-act${pop === "dislike" ? " pop" : ""}`}
          aria-pressed={rating.rating === "dislike"}
          aria-label={t("watch.dislike")}
          onClick={() => rate("dislike")}
          onAnimationEnd={() => setPop(null)}
          disabled={!rating.ready}
        >
          <ThumbDownIcon filled={rating.rating === "dislike"} />
        </button>
        <button type="button" className="icon-btn wm-act" aria-label={t("menu.share")} onClick={() => shareVideo(video.id, video.title)}>
          <ShareIcon />
        </button>
        <button type="button" className="icon-btn wm-act" aria-label={t("menu.saveToPlaylist")} onClick={() => setSheet(true)}>
          <BookmarkIcon />
        </button>
        {sheet && <PlaylistSheet video={video} onClose={() => setSheet(false)} />}
      </>
    );
  }

  return (
    <>
      <div className="seg-btn" role="group" aria-label={t("watch.rating")}>
        <button
          type="button"
          className={`seg-start${pop === "like" ? " pop" : ""}`}
          aria-pressed={rating.rating === "like"}
          aria-label={t("watch.like")}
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
          aria-label={t("watch.dislike")}
          onClick={() => rate("dislike")}
          onAnimationEnd={() => setPop(null)}
          disabled={!rating.ready}
        >
          <ThumbDownIcon filled={rating.rating === "dislike"} />
        </button>
      </div>
      <button type="button" className="pill-btn" onClick={() => shareVideo(video.id, video.title)}>
        <ShareIcon size={20} /> {t("menu.share")}
      </button>
      <button type="button" className="pill-btn" onClick={() => setSheet(true)}>
        <BookmarkIcon size={20} /> {t("menu.saveToPlaylist")}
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

/**
 * 채널 주인이 고정한 댓글만 보여 준다. 없으면 아무것도 그리지 않는다.
 * pinned-on-tap 옵션이면 재생할 때마다 할당량을 쓰지 않도록 '고정 댓글 보기'를 누를 때만 불러온다.
 */
export function PinnedComment({ video, onTap, card = false }: { video: Video; onTap: boolean; card?: boolean }) {
  const [state, setState] = useState<"idle" | "loading" | "none" | "error" | Pinned>("idle");
  const [expanded, setExpanded] = useState(false);
  const t = useT();
  const load = useCallback(async () => {
    setState("loading");
    const r = await getJson<{ comment: Pinned | null }>(`/api/pinned?video=${video.id}&channel=${video.channelId}`);
    setState(!r.ok ? "error" : r.data.comment ? r.data.comment : "none");
  }, [video.id, video.channelId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 다른 영상으로 바뀌면 처음 상태로
    if (onTap) setState("idle");
    else load();
  }, [onTap, load]);
  if (card) return <PinnedCard state={state} onTap={onTap} load={load} expanded={expanded} setExpanded={setExpanded} />;
  // 없음·실패·로딩을 구분한다. 자동으로 불러올 때는 로딩과 없음은 조용히 두고 실패만 알린다.
  if (state === "none") return onTap ? <div className="pinned-none">{t("watch.noPinned")}</div> : null;
  if (state === "error") {
    return (
      <div className="pinned-none">
        {t("watch.pinnedFailed")}{" "}
        <button type="button" className="pill-btn" onClick={load}>
          {t("common.retry")}
        </button>
      </div>
    );
  }
  if (state === "idle" || state === "loading") {
    if (!onTap) return null;
    return (
      <button type="button" className="pill-btn pinned-load" onClick={load} disabled={state === "loading"}>
        <PinIcon size={16} /> {state === "loading" ? t("watch.pinnedLoading") : t("watch.showPinned")}
      </button>
    );
  }
  const c = state;
  const long = c.text.length > 220 || c.text.split("\n").length > 4;
  return (
    <section className="pinned" aria-label={t("watch.pinned")}>
      <img className="pinned-avatar" src={c.authorAvatar} alt="" referrerPolicy="no-referrer" />
      <div className="pinned-body">
        <div className="pinned-badge">
          <PinIcon size={16} /> {t("watch.pinnedBy", { name: c.author })}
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
            {expanded ? t("watch.showLess") : t("watch.more")}
          </button>
        )}
        <div className="pinned-foot">
          <ThumbUpIcon size={16} /> {c.likeCount > 0 ? fmtCount(c.likeCount) : ""}
          {c.replyCount > 0 && <span className="pinned-replies">{tCount("watch.replies", c.replyCount)}</span>}
        </div>
      </div>
    </section>
  );
}

/**
 * 좁은 화면의 고정 댓글: YouTube 모바일 시청 화면의 댓글 카드 모양(m.youtube.com yt-video-metadata-carousel-view-model:
 * 둥글기 12px, 안쪽 12px, 바깥 8px 0 12px, 배경 검정 .05/흰 .1, 제목 14/20 500 + 보조 14/20 회색, 24px 아바타 + 14/20 두 줄).
 * 고정 댓글만 보이고, pinned-on-tap 이면 카드를 눌러야 불러오는 동작은 그대로다. 불러온 뒤 누르면 펼친다.
 */
function PinnedCard({
  state,
  onTap,
  load,
  expanded,
  setExpanded,
}: {
  state: "idle" | "loading" | "none" | "error" | Pinned;
  onTap: boolean;
  load: () => void;
  expanded: boolean;
  setExpanded: (f: (x: boolean) => boolean) => void;
}) {
  const t = useT();
  if (typeof state === "string") {
    if (!onTap && (state === "idle" || state === "loading" || state === "none")) return null;
    const body =
      state === "error" ? t("watch.pinnedFailed") : state === "none" ? t("watch.noPinned") : state === "loading" ? t("watch.pinnedLoading") : t("watch.showPinned");
    const clickable = state === "idle" || state === "error";
    return (
      <button type="button" className="cmt-card" onClick={clickable ? load : undefined} disabled={!clickable} aria-live="polite">
        <span className="cmt-card-head">
          <span className="cmt-card-title">{t("watch.pinned")}</span>
        </span>
        <span className="cmt-card-row">
          <span className="cmt-card-pin" aria-hidden>
            <PinIcon size={16} />
          </span>
          <span className="cmt-card-text muted">
            {body}
            {state === "error" && <span className="cmt-card-retry"> {t("common.retry")}</span>}
          </span>
        </span>
      </button>
    );
  }
  const c = state;
  return (
    <section className={`cmt-card${expanded ? " expanded" : ""}`} aria-label={t("watch.pinned")}>
      <button type="button" className="cmt-card-hit" onClick={() => setExpanded((x) => !x)} aria-expanded={expanded}>
        <span className="cmt-card-head">
          <span className="cmt-card-title">{t("watch.pinned")}</span>
          <span className="cmt-card-sub">{t("watch.pinnedBy", { name: c.author })}</span>
        </span>
        <span className="cmt-card-row">
          <img className="cmt-card-avatar" src={c.authorAvatar} alt="" referrerPolicy="no-referrer" />
          <span className="cmt-card-text">{c.text}</span>
        </span>
      </button>
      {expanded && (
        <div className="cmt-card-foot">
          <a href={c.authorUrl} target="_blank" rel="noreferrer" className="pinned-author">
            {c.author}
          </a>
          <span>{timeAgo(c.publishedAt)}</span>
          <span className="cmt-card-likes">
            <ThumbUpIcon size={16} /> {c.likeCount > 0 ? fmtCount(c.likeCount) : ""}
          </span>
          {c.replyCount > 0 && <span className="pinned-replies">{tCount("watch.replies", c.replyCount)}</span>}
        </div>
      )}
    </section>
  );
}

/** YouTube 에서 열기: 좁은 화면 시청 화면의 아이콘 줄 끝에 둔다. */
export function OpenInYouTube({ href }: { href: string }) {
  const t = useT();
  return (
    <a className="icon-btn wm-act" href={href} target="_blank" rel="noreferrer" aria-label={t("watch.openInYouTube")} title={t("watch.openInYouTube")}>
      <NewTabIcon />
    </a>
  );
}
