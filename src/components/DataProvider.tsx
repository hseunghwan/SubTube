"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getJson, putJson, type StatusResponse } from "@/lib/client";
import type { Channel, Settings, Video } from "@/lib/types";

type FeedError = { channelId: string; message: string };
type FeedState =
  | { kind: "loading" }
  | { kind: "login" }
  | { kind: "error"; message: string }
  | { kind: "ready"; videos: Video[]; errors: FeedError[] };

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
  reload: (force?: boolean) => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  setSelectedLocal: (ids: string[]) => void;
};

const DataContext = createContext<Ctx | null>(null);

export function useData(): Ctx {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("DataProvider 밖에서 useData 호출");
  return ctx;
}

export default function DataProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [settings, setSettings] = useState<Settings>({ hideShorts: true, playMode: "embed" });
  const [channels, setChannels] = useState<Channel[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [feed, setFeed] = useState<FeedState>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [channelFilter, setChannelFilter] = useState<string | null>(null);

  const reload = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    try {
      const st = await getJson<StatusResponse>("/api/status");
      if (!st.ok) return setFeed({ kind: "error", message: st.message });
      setStatus(st.data);
      setSettings(st.data.settings);
      if (!st.data.loggedIn) return setFeed({ kind: "login" });

      const [ch, fd] = await Promise.all([
        getJson<{ channels: Channel[]; selected: string[] }>("/api/channels"),
        getJson<{ videos: Video[]; errors: FeedError[] }>(`/api/feed${force ? "?refresh=1" : ""}`),
      ]);
      if (ch.ok) {
        setChannels(ch.data.channels);
        setSelected(ch.data.selected);
      }
      if (!fd.ok) return setFeed(fd.status === 401 ? { kind: "login" } : { kind: "error", message: fd.message });
      setFeed({ kind: "ready", ...fd.data });
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 앱 시작 시 1회 로드
    reload(false);
  }, [reload]);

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
      reload,
      updateSettings,
      setSelectedLocal: setSelected,
    }),
    [status, settings, channels, selected, feed, refreshing, query, channelFilter, reload, updateSettings],
  );
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
