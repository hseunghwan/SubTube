"use client";

/* eslint-disable @next/next/no-img-element -- 채널 아바타는 yt3.ggpht.com 원본을 쓴다 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { getJson, putJson } from "@/lib/client";
import type { Channel } from "@/lib/types";
import { useData } from "./DataProvider";

type ChannelsResponse = { channels: Channel[]; selected: string[]; fetchedAt: number };

export default function ChannelPicker() {
  const { reload, setSelectedLocal } = useData();
  const [channels, setChannels] = useState<Channel[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [onlySelected, setOnlySelected] = useState(false);
  const [error, setError] = useState<{ login: boolean; message: string } | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [loading, setLoading] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function load(refresh: boolean) {
    setLoading(true);
    const r = await getJson<ChannelsResponse>(`/api/channels${refresh ? "?refresh=1" : ""}`);
    setLoading(false);
    if (!r.ok) return setError({ login: r.status === 401, message: r.message });
    setError(null);
    setChannels(r.data.channels);
    setSelected(new Set(r.data.selected));
    setFetchedAt(r.data.fetchedAt);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 시 1회 데이터 로드
    load(false);
  }, []);

  function commit(next: Set<string>) {
    setSelected(next);
    setSaveState("saving");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      putJson("/api/selection", { selected: [...next] })
        .then(() => {
          setSaveState("saved");
          setSelectedLocal([...next]);
          reload(false);
        })
        .catch(() => setSaveState("error"));
    }, 300);
  }

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    commit(next);
  }

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (channels ?? []).filter(
      (c) => (!q || c.title.toLowerCase().includes(q)) && (!onlySelected || selected.has(c.id)),
    );
  }, [channels, query, onlySelected, selected]);

  function setShown(on: boolean) {
    const next = new Set(selected);
    for (const c of shown) {
      if (on) next.add(c.id);
      else next.delete(c.id);
    }
    commit(next);
  }

  if (error) {
    return (
      <main className="picker">
        <div className="empty">
          <h2>{error.login ? "Google 계정으로 로그인하세요" : "구독 목록을 불러오지 못했습니다"}</h2>
          {error.login ? "로그인하면 내 구독 채널 목록을 가져옵니다." : error.message}
          {error.login && (
            <div style={{ marginTop: 16 }}>
              <a className="pill-outline" href="/api/auth/login">
                Google 로그인
              </a>
            </div>
          )}
        </div>
      </main>
    );
  }

  const saveText = { idle: "", saving: "저장 중…", saved: "저장됨", error: "저장 실패" }[saveState];

  return (
    <main className="picker">
      <h1 className="page-title">채널 선택</h1>
      <p className="page-desc">피드에 넣을 구독 채널을 체크하세요. 선택은 바로 저장됩니다.</p>
      <div className="picker-bar">
        <input
          className="search"
          placeholder="채널 검색"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="채널 검색"
        />
        <button className="chip" aria-pressed={onlySelected} onClick={() => setOnlySelected((v) => !v)}>
          선택한 것만
        </button>
        <button className="pill-btn" onClick={() => setShown(true)} disabled={!shown.length}>
          보이는 채널 모두 선택
        </button>
        <button className="pill-btn" onClick={() => setShown(false)} disabled={!shown.length}>
          모두 해제
        </button>
        <button className="pill-btn" onClick={() => load(true)} disabled={loading} title="YouTube에서 구독 목록을 다시 가져옵니다">
          {loading ? "불러오는 중…" : "↻ 구독 목록 다시 가져오기"}
        </button>
        <span className="count">
          {channels ? `${selected.size} / ${channels.length}개 선택` : ""} <span className="saved-hint">{saveText}</span>
          {selected.size > 0 && (
            <>
              {" "}
              · <Link href="/" style={{ color: "var(--accent)" }}>피드 보기 →</Link>
            </>
          )}
        </span>
      </div>
      {fetchedAt && (
        <p className="saved-hint" style={{ margin: "0 0 12px" }}>
          구독 목록 기준 시각: {new Date(fetchedAt).toLocaleString("ko")}
        </p>
      )}

      {!channels ? (
        <div className="empty">구독 목록을 불러오는 중…</div>
      ) : shown.length === 0 ? (
        <div className="empty">조건에 맞는 채널이 없습니다.</div>
      ) : (
        <div className="channel-grid">
          {shown.map((c) => {
            const on = selected.has(c.id);
            return (
              <label key={c.id} className={`channel-item${on ? " on" : ""}`}>
                <input type="checkbox" checked={on} onChange={() => toggle(c.id)} />
                {c.thumbnail ? <img className="avatar" src={c.thumbnail} alt="" loading="lazy" /> : <span className="avatar" />}
                <span className="channel-name" title={c.title}>
                  {c.title}
                </span>
              </label>
            );
          })}
        </div>
      )}
    </main>
  );
}
