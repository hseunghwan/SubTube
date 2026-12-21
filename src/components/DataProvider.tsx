"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getJson, putJson, type StatusResponse } from "@/lib/client";
import { syncThemeToSession } from "@/lib/theme";
import type { Channel, FeedKind, Settings, Video } from "@/lib/types";

type FeedError = { channelId: string; message: string; quota?: boolean };
type FeedState =
  | { kind: "loading" }
  | { kind: "login" }
  | { kind: "error"; code: string } // code: 서버 error 값(quota_exceeded 등). 화면에는 HTTP·API 원문을 보이지 않는다
  | {
      kind: "ready";
      videos: Video[];
      errors: FeedError[];
      nextCursor: string | null;
      hasMore: boolean;
      loadingMore: boolean;
      moreError?: string; // 위와 같은 오류 코드
      /** 검색: 맞는 영상 전체 개수(첫 페이지 기준) */
      total?: number;
      /** 검색: 옛 영상을 아직 받는 중인 채널이 있다 */
      pending?: boolean;
    };

/** /api/feed 와 /api/search 가 같은 모양으로 준다. total·pending 은 검색에만 있다. */
type FeedPage = { videos: Video[]; errors: FeedError[]; nextCursor: string | null; hasMore: boolean; total?: number; pending?: boolean };

type Ctx = {
  status: StatusResponse | null;
  settings: Settings;
  channels: Channel[];
  selected: string[];
  feed: FeedState;
  refreshing: boolean;
  query: string;
  setQuery: (q: string) => void;
  channelFilter: string | null;
  setChannelFilter: (id: string | null) => void;
  kind: FeedKind;
  setKind: (k: FeedKind) => void;
  reload: (force?: boolean) => Promise<void>;
  loadMore: () => void;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  setSelectedLocal: (ids: string[]) => void;
};

const DataContext = createContext<Ctx | null>(null);

/**
 * 피드에서 재생 켬/끔. 사용자가 고르지 않았으면 기본 켬, 단 움직임 줄이기나 데이터 절약(Save-Data)이면 끔.
 */
export function useInlinePlayback(): boolean {
  const { settings } = useData();
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 기기 설정은 클라이언트에서만 알 수 있다
    setAuto(!(matchMedia("(prefers-reduced-motion: reduce)").matches || conn?.saveData));
  }, []);
  return settings.inlinePlayback ?? auto;
}

export function useData(): Ctx {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("DataProvider 밖에서 useData 호출");
  return ctx;
}

export default function DataProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [settings, setSettings] = useState<Settings>({ playMode: "embed" });
  const [channels, setChannels] = useState<Channel[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [feed, setFeed] = useState<FeedState>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQueryState] = useState("");

  // 검색어는 탭의 sessionStorage 에 두어 새로고침에도 유지하고, 다른 페이지로 가도 상단바에 남게 한다.
  // 주소(?q=)에는 남기지 않는다: 페이지 주소는 GA 페이지 조회와 Sentry 기록에 실리므로 검색어가 함께 나간다.
  // 예전 주소(/?q=)로 들어오면 검색어만 옮기고 주소에서는 지운다.
  useEffect(() => {
    const url = new URL(location.href);
    let q = url.searchParams.get("q");
    if (q !== null) {
      url.searchParams.delete("q");
      history.replaceState(history.state, "", url);
    } else {
      try {
        q = sessionStorage.getItem("q");
      } catch {}
    }
    if (!q) return;
    try {
      sessionStorage.setItem("q", q);
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 첫 로드 때 주소/세션에서 검색어 복원
    setQueryState(q);
  }, []);

  const setQuery = useCallback((q: string) => {
    setQueryState(q);
    try {
      if (q) sessionStorage.setItem("q", q);
      else sessionStorage.removeItem("q");
    } catch {}
  }, []);
  const [channelFilter, setChannelFilter] = useState<string | null>(null);
  const [kind, setKind] = useState<FeedKind>("video");

  // 첫 페이지 요청 번호. 필터가 바뀌거나 새로고침하면 이전 요청의 응답은 버린다.
  const seq = useRef(0);
  const feedRef = useRef(feed);
  // 자식(Feed)의 effect 가 loadMore 를 부르기 전에 최신 상태가 들어가도록 layout effect 로 갱신한다.
  useLayoutEffect(() => {
    feedRef.current = feed;
  }, [feed]);
  const moreInFlight = useRef(false);
  const [nonce, setNonce] = useState(0);
  const forceNext = useRef(false);
  const settled = useRef<(() => void) | null>(null);
  const loggedIn = status?.loggedIn ?? false;

  // 검색어가 있으면 같은 칩·채널 필터로 서버 검색(/api/search)을, 없으면 피드를 부른다.
  const feedUrl = useCallback(
    (cursor: string | null, force: boolean) => {
      const p = new URLSearchParams({ kind });
      if (query) p.set("q", query);
      if (cursor) p.set("cursor", cursor);
      if (channelFilter) p.set("channel", channelFilter);
      if (force && !query) p.set("refresh", "1");
      return query ? `/api/search?${p}` : `/api/feed?${p}`;
    },
    [channelFilter, kind, query],
  );

  const load = useCallback(async (force: boolean) => {
    if (force) setRefreshing(true);
    try {
      const st = await getJson<StatusResponse>("/api/status");
      if (!st.ok) return setFeed({ kind: "error", code: st.code });
      setStatus(st.data);
      syncThemeToSession(st.data.loggedIn);
      setSettings(st.data.settings);
      if (!st.data.loggedIn) return setFeed({ kind: "login" });

      const ch = await getJson<{ channels: Channel[]; selected: string[] }>("/api/channels");
      if (ch.ok) {
        setChannels(ch.data.channels);
        setSelected(ch.data.selected);
      }
      // 첫 페이지는 아래 effect 가 현재 필터로 불러온다. 끝날 때까지 기다린다.
      forceNext.current = force;
      await new Promise<void>((resolve) => {
        settled.current?.();
        settled.current = resolve;
        setNonce((n) => n + 1);
      });
    } finally {
      setRefreshing(false);
    }
  }, []);

  // 당겨서 새로고침(force) 중에 또 당기면 진행 중인 것과 합쳐 요청을 다시 보내지 않는다.
  const forceInFlight = useRef<Promise<void> | null>(null);
  const reload = useCallback((force = false): Promise<void> => {
    if (force && forceInFlight.current) return forceInFlight.current;
    const run = load(force);
    if (force) {
      forceInFlight.current = run;
      run.finally(() => {
        if (forceInFlight.current === run) forceInFlight.current = null;
      }).catch(() => undefined);
    }
    return run;
  }, [load]);

  useEffect(() => {
    reload(false);
  }, [reload]);

  // 첫 페이지: 새로고침(nonce) 또는 탭·채널 필터가 바뀔 때.
  useEffect(() => {
    if (!nonce || !loggedIn) return;
    const my = ++seq.current;
    const force = forceNext.current;
    forceNext.current = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 필터가 바뀌면 목록을 비우고 다시 받는다
    setFeed({ kind: "loading" });
    getJson<FeedPage>(feedUrl(null, force)).then((fd) => {
      if (my !== seq.current) return;
      if (!fd.ok) setFeed(fd.status === 401 ? { kind: "login" } : { kind: "error", code: fd.code });
      else setFeed({ kind: "ready", ...fd.data, loadingMore: false });
      settled.current?.();
      settled.current = null;
    });
  }, [nonce, loggedIn, feedUrl]);

  const loadMore = useCallback(() => {
    const cur = feedRef.current;
    if (cur.kind !== "ready" || !cur.hasMore || cur.loadingMore || moreInFlight.current) return;
    moreInFlight.current = true;
    const my = seq.current;
    setFeed({ ...cur, loadingMore: true, moreError: undefined });
    getJson<FeedPage>(feedUrl(cur.nextCursor, false)).then((fd) => {
      moreInFlight.current = false;
      if (my !== seq.current) return;
      setFeed((prev) => {
        if (prev.kind !== "ready") return prev;
        if (!fd.ok) return { ...prev, loadingMore: false, moreError: fd.code };
        const seen = new Set(prev.videos.map((v) => v.id));
        const errors = [...prev.errors];
        for (const e of fd.data.errors) {
          if (!errors.some((x) => x.channelId === e.channelId && x.message === e.message)) errors.push(e);
        }
        return {
          kind: "ready",
          videos: [...prev.videos, ...fd.data.videos.filter((v) => !seen.has(v.id))],
          errors,
          nextCursor: fd.data.nextCursor,
          hasMore: fd.data.hasMore,
          loadingMore: false,
          total: prev.total,
          pending: prev.pending,
        };
      });
    }, () => {
      moreInFlight.current = false;
      if (my !== seq.current) return;
      setFeed((prev) => (prev.kind === "ready" ? { ...prev, loadingMore: false, moreError: "network" } : prev));
    });
  }, [feedUrl]);

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...patch }));
    await putJson("/api/settings", patch).catch(() => undefined);
  }, []);

  const value = useMemo<Ctx>(
    () => ({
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
      reload,
      loadMore,
      updateSettings,
      setSelectedLocal: setSelected,
    }),
    [status, settings, channels, selected, feed, refreshing, query, setQuery, channelFilter, kind, reload, loadMore, updateSettings],
  );
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
