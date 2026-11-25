"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getJson, putJson, type StatusResponse } from "@/lib/client";
import { MOCK_PLAYBACK_VIDEO_ID } from "@/lib/mock";
import type { Channel, Settings, Video } from "@/lib/types";
import Player from "./Player";
import VideoCard, { SkeletonCard } from "./VideoCard";

type FeedResponse = { videos: Video[]; errors: { channelId: string; message: string }[] };
type ChannelsResponse = { channels: Channel[]; selected: string[] };

type State =
  | { kind: "loading" }
  | { kind: "login" }
  | { kind: "error"; message: string }
  | { kind: "ready"; videos: Video[]; errors: FeedResponse["errors"] };

export default function Feed() {
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [settings, setSettings] = useState<Settings>({ hideShorts: true, playMode: "embed" });
  const [channels, setChannels] = useState<Channel[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [filter, setFilter] = useState<string | null>(null);
  const [playing, setPlaying] = useState<Video | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const load = useCallback(async (force: boolean) => {
    const st = await getJson<StatusResponse>("/api/status");
    if (!st.ok) return setState({ kind: "error", message: st.message });
    setStatus(st.data);
    setSettings(st.data.settings);
    if (!st.data.loggedIn) return setState({ kind: "login" });

    const [ch, feed] = await Promise.all([
      getJson<ChannelsResponse>("/api/channels"),
      getJson<FeedResponse>(`/api/feed${force ? "?refresh=1" : ""}`),
    ]);
    if (ch.ok) {
      setChannels(ch.data.channels);
      setSelected(ch.data.selected);
    }
    if (!feed.ok) {
      return setState(feed.status === 401 ? { kind: "login" } : { kind: "error", message: feed.message });
    }
    setState({ kind: "ready", ...feed.data });
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 시 1회 데이터 로드
    load(false);
    setAuthError(new URLSearchParams(location.search).get("auth_error"));
  }, [load]);

  const closePlayer = useCallback(() => setPlaying(null), []);

  async function refresh() {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }

  async function updateSettings(patch: Partial<Settings>) {
    setSettings((s) => ({ ...s, ...patch }));
    await putJson("/api/settings", patch).catch(() => undefined);
  }

  const avatars = useMemo(() => new Map(channels.map((c) => [c.id, c.thumbnail])), [channels]);
  const chipChannels = useMemo(
    () => channels.filter((c) => selected.includes(c.id)),
    [channels, selected],
  );

  const visible = useMemo(() => {
    if (state.kind !== "ready") return [];
    return state.videos.filter((v) => (!settings.hideShorts || !v.isShort) && (!filter || v.channelId === filter));
  }, [state, settings.hideShorts, filter]);

  function open(v: Video) {
    const id = status?.mode === "mock" ? MOCK_PLAYBACK_VIDEO_ID : v.id;
    if (settings.playMode === "tab") {
      window.open(`https://www.youtube.com/watch?v=${id}`, "_blank", "noopener");
      return;
    }
    setPlaying(v);
  }

  return (
    <>
      <div className="toolbar">
        <div className="chips">
          <button className="chip" aria-pressed={filter === null} onClick={() => setFilter(null)}>
            전체
          </button>
          {chipChannels.map((c) => (
            <button key={c.id} className="chip" aria-pressed={filter === c.id} onClick={() => setFilter(c.id)}>
              {c.title}
            </button>
          ))}
        </div>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.hideShorts}
            onChange={(e) => updateSettings({ hideShorts: e.target.checked })}
          />
          Shorts 숨기기
        </label>
        <label className="toggle" title="임베드에서 광고가 나오거나 로그인이 안 붙을 때 youtube.com 새 탭으로 엽니다">
          <input
            type="checkbox"
            checked={settings.playMode === "tab"}
            onChange={(e) => updateSettings({ playMode: e.target.checked ? "tab" : "embed" })}
          />
          새 탭에서 재생
        </label>
        <button className="btn" onClick={refresh} disabled={refreshing}>
          {refreshing ? "새로고침 중…" : "↻ 새로고침"}
        </button>
      </div>

      {authError && (
        <div className="banner">
          로그인에 실패했습니다 ({authError}). Google 콘솔의 리디렉션 URI가 <code>/api/auth/callback</code>과 정확히
          같은지, 테스트 사용자에 계정이 추가돼 있는지, 브라우저를 <code>localhost</code> 주소로 열었는지 확인하세요.
        </div>
      )}
      <main className="page">
        {state.kind === "loading" && (
          <div className="grid">
            {Array.from({ length: 12 }, (_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        )}
        {state.kind === "login" && (
          <div className="empty">
            <h2>Google 계정으로 로그인하세요</h2>
            구독 채널 목록을 읽기 위해 YouTube 읽기 권한(youtube.readonly)만 요청합니다.
            <div style={{ marginTop: 16 }}>
              <a className="btn btn-primary" href="/api/auth/login">
                Google 로그인
              </a>
            </div>
          </div>
        )}
        {state.kind === "error" && (
          <div className="empty">
            <h2>피드를 불러오지 못했습니다</h2>
            {state.message}
          </div>
        )}
        {state.kind === "ready" && selected.length === 0 && (
          <div className="empty">
            <h2>아직 고른 채널이 없습니다</h2>
            피드에 넣을 구독 채널을 먼저 골라주세요.
            <div style={{ marginTop: 16 }}>
              <Link className="btn btn-primary" href="/channels">
                채널 고르기
              </Link>
            </div>
          </div>
        )}
        {state.kind === "ready" && selected.length > 0 && visible.length === 0 && (
          <div className="empty">
            <h2>표시할 영상이 없습니다</h2>
            {settings.hideShorts ? "Shorts 숨기기를 끄면 더 보일 수 있습니다." : null}
          </div>
        )}
        {state.kind === "ready" && visible.length > 0 && (
          <div className="grid">
            {visible.map((v) => (
              <VideoCard key={v.id} video={v} avatar={avatars.get(v.channelId)} onOpen={open} />
            ))}
          </div>
        )}
      </main>

      {state.kind === "ready" && state.errors.length > 0 && (
        <details className="error-list">
          <summary>일부 채널을 불러오지 못했습니다 ({state.errors.length})</summary>
          <ul>
            {state.errors.map((e, i) => (
              <li key={i}>
                {e.channelId}: {e.message}
              </li>
            ))}
          </ul>
        </details>
      )}

      {playing && (
        <Player
          video={playing}
          embedId={status?.mode === "mock" ? MOCK_PLAYBACK_VIDEO_ID : playing.id}
          onClose={closePlayer}
        />
      )}
    </>
  );
}
