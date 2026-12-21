"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { tCount, useLocale, useT, type MessageKey } from "@/lib/i18n";
import { MOCK_PLAYBACK_VIDEO_ID } from "@/lib/mock";
import type { FeedKind, Video } from "@/lib/types";
import { useData, useInlinePlayback } from "./DataProvider";
import { CloseIcon } from "./Icons";
import InlinePreview from "./InlinePreview";
import KindTabs from "./KindTabs";
import { usePlayer } from "./MiniPlayer";
import PullToRefresh from "./PullToRefresh";
import { useSwipeTabs } from "./useSwipeTabs";
import VideoCard, { SkeletonCard } from "./VideoCard";

const KIND_CHIPS: { kind: FeedKind; label: MessageKey }[] = [
  { kind: "video", label: "feed.kind.video" },
  { kind: "short", label: "feed.kind.short" },
  { kind: "live", label: "feed.kind.live" },
  { kind: "all", label: "feed.kind.all" },
];
const KIND_ORDER = KIND_CHIPS.map((c) => c.kind);

// 시청 화면으로 갔다가 돌아왔을 때 피드 스크롤 위치를 되살린다(목록은 DataProvider 가 들고 있다).
let savedScrollY = 0;

export default function Feed() {
  const {
    status,
    settings,
    channels,
    selected,
    feed,
    refreshing,
    query,
    setQuery,
    channelFilter,
    setChannelFilter,
    kind,
    setKind,
    loadMore,
    reload,
  } = useData();
  const [authError, setAuthError] = useState<string | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const inlinePlayback = useInlinePlayback();
  // 미니 플레이어가 재생 중이면 피드 미리 재생은 쉰다(소리·대역폭이 겹치지 않게).
  const { playing: miniPlaying } = usePlayer();
  const [nearBottom, setNearBottom] = useState(false);
  const restored = useRef(false);
  const t = useT();

  // 바닥 근처(아래 1500px 이내)에 오면 다음 페이지. 불러온 뒤에도 여전히 바닥 근처면 계속 부른다.
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setNearBottom(e.isIntersecting), { rootMargin: "0px 0px 1500px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const ready = feed.kind === "ready";
  const canLoadMore = ready && feed.hasMore && !feed.loadingMore && !feed.moreError;
  const loadedCount = ready ? feed.videos.length : 0;
  useEffect(() => {
    // 검색 중에는 자동으로 끝까지 불러오지 않는다(쿼터 보호). 아래 버튼으로만 더 불러온다.
    if (nearBottom && canLoadMore && !query) loadMore();
  }, [nearBottom, canLoadMore, loadMore, query, loadedCount]);

  useEffect(() => {
    if (!ready || restored.current) return;
    restored.current = true;
    if (savedScrollY > 0) {
      const y = savedScrollY;
      requestAnimationFrame(() => window.scrollTo(0, y));
    }
  }, [ready]);

  useEffect(() => {
    const onScroll = () => {
      if (restored.current) savedScrollY = window.scrollY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- OAuth 콜백이 넘긴 오류 표시
    setAuthError(new URLSearchParams(location.search).get("auth_error"));
  }, []);

  const avatars = useMemo(() => new Map(channels.map((c) => [c.id, c.thumbnail])), [channels]);
  const locale = useLocale();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 언어가 바뀔 때만 다시 만든다(KindTabs 가 tabs 로 위치를 다시 잰다)
  const kindTabs = useMemo(() => KIND_CHIPS.map((c) => ({ kind: c.kind, label: t(c.label) })), [locale]);
  const filterChannel = channelFilter ? channels.find((c) => c.id === channelFilter) : undefined;
  // 피드를 가로로 밀어 탭을 넘긴다(칩을 누른 것과 같다).
  // 끄는 동안 선택 알약도 넘어갈 쪽으로 살짝 따라간다(피드와 반대 방향 = 다음 탭 쪽).
  useSwipeTabs(rootRef, gridRef, KIND_ORDER, kind, setKind, selected.length > 0, (offset) => {
    const pill = pillRef.current;
    if (!pill) return;
    pill.classList.toggle("dragging", offset !== 0);
    pill.style.translate = offset ? `${-offset * 0.4}px 0` : "";
  });

  const visible = useMemo(() => {
    if (feed.kind !== "ready") return [];
    const q = query.toLowerCase();
    return feed.videos.filter(
      (v) =>
        (!channelFilter || v.channelId === channelFilter) &&
        (!q || v.title.toLowerCase().includes(q) || v.channelTitle.toLowerCase().includes(q)),
    );
  }, [feed, channelFilter, query]);

  function open(v: Video, e: React.MouseEvent) {
    if (settings.playMode !== "tab") return; // 기본: /watch 로 이동
    e.preventDefault();
    const id = status?.mode === "mock" ? MOCK_PLAYBACK_VIDEO_ID : v.id;
    window.open(`https://www.youtube.com/watch?v=${id}`, "_blank", "noopener");
  }

  return (
    <div className="browse" ref={rootRef}>
      {/* 지금 고른 필터 탭으로 다시 받는다(reload 는 RSS 만 다시 읽어 API 할당량을 쓰지 않는다). */}
      <PullToRefresh
        onRefresh={() => reload(true)}
        enabled={(feed.kind === "ready" || feed.kind === "error") && !refreshing}
      />
      {authError && (
        <div className="notice">
          {authError === "not_allowed" ? t("feed.notAllowed") : t("feed.signInFailed")}
        </div>
      )}
      {status?.mode === "live" && status.loggedIn && status.canWrite === false && (
        <div className="notice">
          {t("feed.needScope")}{" "}
          <a className="pill-btn" href="/api/auth/login">
            {t("feed.grant")}
          </a>
        </div>
      )}
      {status?.mode === "mock" && (
        <div className="notice">
          <b>{t("account.mockMode")}</b> — {t("feed.mockNotice")}
        </div>
      )}

      {selected.length > 0 && (
        <div className="chip-bar">
          <div className="chips kind-tabs" role="toolbar" aria-label={t("feed.kindLabel")}>
            {filterChannel && (
              <button
                className="chip chip-channel"
                aria-pressed
                title={t("feed.clearChannelFilter")}
                onClick={() => setChannelFilter(null)}
              >
                {filterChannel.title} <CloseIcon size={18} />
              </button>
            )}
            <KindTabs tabs={kindTabs} kind={kind} onSelect={setKind} pillRef={pillRef} />
          </div>
        </div>
      )}

      {query && (
        <div className="query-row">
          {tCount("feed.results", visible.length, { q: query })}
          <button className="pill-btn" onClick={() => setQuery("")}>
            {t("feed.clearSearch")}
          </button>
        </div>
      )}

      <div className="rich-grid" ref={gridRef}>
        {feed.kind === "loading" && (
          <>
            <span className="sr-only" role="status">
              {t("feed.loading")}
            </span>
            {Array.from({ length: 12 }, (_, i) => <SkeletonCard key={i} />)}
          </>
        )}
        {feed.kind === "ready" && visible.map((v) => <VideoCard key={v.id} video={v} avatar={avatars.get(v.channelId)} onOpen={open} />)}
        {feed.kind === "ready" && feed.loadingMore && Array.from({ length: 4 }, (_, i) => <SkeletonCard key={`more-${i}`} />)}
        {feed.kind === "ready" && status?.mode !== "mock" && (
          <InlinePreview gridRef={gridRef} videos={visible} enabled={inlinePlayback && !miniPlaying} openInTab={settings.playMode === "tab"} />
        )}
      </div>
      <div ref={sentinel} className="feed-sentinel" aria-hidden />
      {feed.kind === "ready" && feed.loadingMore && (
        <div className="feed-more" role="status" aria-label={t("feed.loadingMore")}>
          <span className="spinner" />
        </div>
      )}
      {feed.kind === "ready" && feed.moreError && (
        <div className="feed-more">
          {feed.moreError === "quota_exceeded" ? t("apiError.quota_exceeded") : t("feed.moreFailed")}{" "}
          <button className="pill-btn" onClick={() => loadMore()}>
            {t("common.retry")}
          </button>
        </div>
      )}
      {feed.kind === "ready" && query && canLoadMore && (
        <div className="feed-more">
          <button className="pill-btn" onClick={() => loadMore()}>
            {t("feed.searchOlder")}
          </button>
        </div>
      )}
      {feed.kind === "ready" && !feed.hasMore && visible.length > 0 && (
        <div className="feed-more saved-hint">{t("feed.allLoaded")}</div>
      )}

      {feed.kind === "login" && (
        <Empty title={t("auth.signInTitle")}>
          {t("feed.signInBody")}
          <a className="pill-outline" href="/api/auth/login" data-ga-placement="feed">
            <span className="g-circle">G</span> {t("auth.signIn")}
          </a>
        </Empty>
      )}
      {feed.kind === "error" && (
        <Empty title={t("feed.loadFailed")}>
          {feed.code === "quota_exceeded" ? t("apiError.quota_exceeded") : t("feed.retryHint")}
          <button className="pill-btn dark" onClick={() => reload(true)}>
            {t("common.retry")}
          </button>
        </Empty>
      )}
      {feed.kind === "ready" && selected.length === 0 && (
        <Empty title={t("feed.noChannelsTitle")}>
          <Link className="pill-btn dark" href="/channels">
            {t("mini.channels")}
          </Link>
        </Empty>
      )}
      {feed.kind === "ready" && selected.length > 0 && visible.length === 0 && (!feed.hasMore || query) && (
        <Empty title={query ? t("feed.noResults") : t("feed.emptyTitle")}>
          {query ? t("feed.emptyQuery") : null}
        </Empty>
      )}
      {feed.kind === "ready" && feed.errors.length > 0 && (
        <details className="error-list">
          <summary>
            {feed.errors.some((e) => e.quota)
              ? t("apiError.quota_exceeded")
              : feed.errors.every((e) => e.channelId === "*")
                ? t("feed.detailsFailed")
                : t("feed.someFailed")}
          </summary>
          <ul>
            {[...new Set(feed.errors.map((e) => e.channelId))].map((id) => (
              <li key={id}>{id === "*" ? t("feed.detailsFailed") : (channels.find((c) => c.id === id)?.title ?? id)}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      <div className="empty-body">{children}</div>
    </div>
  );
}
