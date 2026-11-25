"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MOCK_PLAYBACK_VIDEO_ID } from "@/lib/mock";
import type { Video } from "@/lib/types";
import { useData } from "./DataProvider";
import VideoCard, { SkeletonCard } from "./VideoCard";

export default function Feed() {
  const { status, settings, channels, selected, feed, query, setQuery, channelFilter, setChannelFilter } = useData();
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- OAuth 콜백이 넘긴 오류 표시
    setAuthError(new URLSearchParams(location.search).get("auth_error"));
  }, []);

  const avatars = useMemo(() => new Map(channels.map((c) => [c.id, c.thumbnail])), [channels]);
  const chipChannels = useMemo(() => channels.filter((c) => selected.includes(c.id)), [channels, selected]);

  const visible = useMemo(() => {
    if (feed.kind !== "ready") return [];
    const q = query.toLowerCase();
    return feed.videos.filter(
      (v) =>
        (!settings.hideShorts || !v.isShort) &&
        (!channelFilter || v.channelId === channelFilter) &&
        (!q || v.title.toLowerCase().includes(q) || v.channelTitle.toLowerCase().includes(q)),
    );
  }, [feed, settings.hideShorts, channelFilter, query]);

  function open(v: Video, e: React.MouseEvent) {
    if (settings.playMode !== "tab") return; // 기본: /watch 로 이동
    e.preventDefault();
    const id = status?.mode === "mock" ? MOCK_PLAYBACK_VIDEO_ID : v.id;
    window.open(`https://www.youtube.com/watch?v=${id}`, "_blank", "noopener");
  }

  return (
    <div className="browse">
      {authError && (
        <div className="notice">
          {authError === "not_allowed" ? (
            <>이 Google 계정은 subfeed 사용이 허용되지 않았습니다. 허용된 계정으로 다시 로그인하세요.</>
          ) : (
            <>
              로그인에 실패했습니다 ({authError}). Google 콘솔의 리디렉션 URI가 <code>/api/auth/callback</code>과 정확히
              같은지, 테스트 사용자에 계정이 추가돼 있는지 확인하세요.
            </>
          )}
        </div>
      )}
      {status?.mode === "mock" && (
        <div className="notice">
          <b>목업 모드</b> — Google OAuth 키가 없어 가상 채널/영상을 보여줍니다. <code>.env.local</code>에{" "}
          <code>GOOGLE_CLIENT_ID</code>/<code>GOOGLE_CLIENT_SECRET</code>을 넣고 서버를 재시작하면 실제 구독으로
          전환됩니다. (재생은 공개 샘플 영상으로 대체)
        </div>
      )}

      {chipChannels.length > 0 && (
        <div className="chip-bar">
          <div className="chips" role="toolbar" aria-label="채널 필터">
            <button className="chip" aria-pressed={!channelFilter} onClick={() => setChannelFilter(null)}>
              전체
            </button>
            {chipChannels.map((c) => (
              <button
                key={c.id}
                className="chip"
                aria-pressed={channelFilter === c.id}
                onClick={() => setChannelFilter(channelFilter === c.id ? null : c.id)}
              >
                {c.title}
              </button>
            ))}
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

      <div className="rich-grid">
        {feed.kind === "loading" && Array.from({ length: 12 }, (_, i) => <SkeletonCard key={i} />)}
        {feed.kind === "ready" && visible.map((v) => <VideoCard key={v.id} video={v} avatar={avatars.get(v.channelId)} onOpen={open} />)}
      </div>

      {feed.kind === "login" && (
        <Empty title="Google 계정으로 로그인하세요">
          허용된 Google 계정만 쓸 수 있습니다. 계정 이메일과 YouTube 읽기 권한(youtube.readonly)만 요청합니다.
          <a className="pill-outline" href="/api/auth/login">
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
      {feed.kind === "ready" && selected.length > 0 && visible.length === 0 && (
        <Empty title="표시할 영상이 없습니다">
          {query ? "검색어를 바꿔 보세요." : settings.hideShorts ? "Shorts 숨기기를 끄면 더 보일 수 있습니다." : null}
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
