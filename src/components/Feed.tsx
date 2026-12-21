"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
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

const KIND_CHIPS: { kind: FeedKind; label: string }[] = [
  { kind: "video", label: "동영상" },
  { kind: "short", label: "Shorts" },
  { kind: "live", label: "라이브" },
  { kind: "all", label: "전체" },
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
          {authError === "not_allowed" ? (
            <>이 Google 계정으로는 로그인할 수 없습니다. 이메일 인증이 끝난 Google 계정으로 다시 로그인하세요.</>
          ) : (
            <>
              로그인에 실패했습니다 ({authError}). Google 콘솔의 리디렉션 URI가 <code>/api/auth/callback</code>과 정확히
              같은지, 테스트 사용자에 계정이 추가돼 있는지 확인하세요.
            </>
          )}
        </div>
      )}
      {status?.mode === "live" && status.loggedIn && status.canWrite === false && (
        <div className="notice">
          좋아요·싫어요, 재생목록 저장, 고정 댓글을 쓰려면 YouTube 권한을 한 번 더 승인해 주세요.{" "}
          <a className="pill-btn" href="/api/auth/login">
            권한 승인
          </a>
        </div>
      )}
      {status?.mode === "mock" && (
        <div className="notice">
          <b>목업 모드</b> — Google OAuth 키가 없어 가상 채널/영상을 보여줍니다. <code>.env.local</code>에{" "}
          <code>GOOGLE_CLIENT_ID</code>/<code>GOOGLE_CLIENT_SECRET</code>을 넣고 서버를 재시작하면 실제 구독으로
          전환됩니다. (재생은 공개 샘플 영상으로 대체)
        </div>
      )}

      {selected.length > 0 && (
        <div className="chip-bar">
          <div className="chips kind-tabs" role="toolbar" aria-label="영상 종류">
            {filterChannel && (
              <button
                className="chip chip-channel"
                aria-pressed
                title="채널 필터 해제"
                onClick={() => setChannelFilter(null)}
              >
                {filterChannel.title} <CloseIcon size={18} />
              </button>
            )}
            <KindTabs tabs={KIND_CHIPS} kind={kind} onSelect={setKind} pillRef={pillRef} />
          </div>
        </div>
      )}

      {query && (
        <div className="query-row">
          &ldquo;{query}&rdquo; 검색 결과 {visible.length}개
          <button className="pill-btn" onClick={() => setQuery("")}>
            검색 지우기
          </button>
        </div>
      )}

      <div className="rich-grid" ref={gridRef}>
        {feed.kind === "loading" && Array.from({ length: 12 }, (_, i) => <SkeletonCard key={i} />)}
        {feed.kind === "ready" && visible.map((v) => <VideoCard key={v.id} video={v} avatar={avatars.get(v.channelId)} onOpen={open} />)}
        {feed.kind === "ready" && feed.loadingMore && Array.from({ length: 4 }, (_, i) => <SkeletonCard key={`more-${i}`} />)}
        {feed.kind === "ready" && status?.mode !== "mock" && (
          <InlinePreview gridRef={gridRef} videos={visible} enabled={inlinePlayback && !miniPlaying} openInTab={settings.playMode === "tab"} />
        )}
      </div>
      <div ref={sentinel} className="feed-sentinel" aria-hidden />
      {feed.kind === "ready" && feed.loadingMore && (
        <div className="feed-more" role="status" aria-label="영상을 더 불러오는 중">
          <span className="spinner" />
        </div>
      )}
      {feed.kind === "ready" && feed.moreError && (
        <div className="feed-more">
          더 불러오지 못했습니다 ({feed.moreError}){" "}
          <button className="pill-btn" onClick={() => loadMore()}>
            다시 시도
          </button>
        </div>
      )}
      {feed.kind === "ready" && query && canLoadMore && (
        <div className="feed-more">
          <button className="pill-btn" onClick={() => loadMore()}>
            이전 영상 더 불러와서 찾기
          </button>
        </div>
      )}
      {feed.kind === "ready" && !feed.hasMore && visible.length > 0 && (
        <div className="feed-more saved-hint">모든 영상을 불러왔습니다</div>
      )}

      {feed.kind === "login" && (
        <Empty title="Google 계정으로 로그인하세요">
          Google 계정이면 누구나 쓸 수 있습니다. 계정 이메일과 YouTube 권한(youtube.force-ssl)을 요청하며, 쓰기는 내가 누른 좋아요·재생목록 저장에만 씁니다.
          <a className="pill-outline" href="/api/auth/login" data-ga-placement="feed">
            <span className="g-circle">G</span> 로그인
          </a>
        </Empty>
      )}
      {feed.kind === "error" && <Empty title="피드를 불러오지 못했습니다">{feed.message}</Empty>}
      {feed.kind === "ready" && selected.length === 0 && (
        <Empty title="아직 고른 채널이 없습니다">
          피드에 넣을 구독 채널을 먼저 골라주세요.
          <Link className="pill-btn dark" href="/channels">
            채널 고르기
          </Link>
        </Empty>
      )}
      {feed.kind === "ready" && selected.length > 0 && visible.length === 0 && (!feed.hasMore || query) && (
        <Empty title="표시할 영상이 없습니다">
          {query ? "검색어를 바꿔 보세요." : null}
        </Empty>
      )}
      {feed.kind === "ready" && feed.errors.length > 0 && (
        <details className="error-list">
          <summary>일부 채널을 불러오지 못했습니다 ({feed.errors.length})</summary>
          <ul>
            {feed.errors.map((e, i) => (
              <li key={i}>
                {e.channelId}: {e.message}
              </li>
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
