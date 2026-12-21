"use client";

/* eslint-disable @next/next/no-img-element -- 채널 아바타는 yt3.ggpht.com 원본을 쓴다 */
import Link from "next/link";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { getJson, putJson } from "@/lib/client";
import { track } from "@/lib/track";
import type { Channel } from "@/lib/types";
import { useData } from "./DataProvider";
import { CloseIcon, RefreshIcon } from "./Icons";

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
  const selectedRef = useRef(selected);
  const [addInput, setAddInput] = useState("");
  const [adding, setAdding] = useState(false);
  const [addMessage, setAddMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function load(refresh: boolean) {
    setLoading(true);
    const r = await getJson<ChannelsResponse>(`/api/channels${refresh ? "?refresh=1" : ""}`);
    setLoading(false);
    if (!r.ok) return setError({ login: r.status === 401, message: r.message });
    setError(null);
    setChannels(r.data.channels);
    selectedRef.current = new Set(r.data.selected);
    setSelected(selectedRef.current);
    setFetchedAt(r.data.fetchedAt);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 시 1회 데이터 로드
    load(false);
  }, []);

  function commit(next: Set<string>) {
    selectedRef.current = next;
    setSelected(next);
    setSaveState("saving");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      putJson<{ firstChannelSelected?: boolean }>("/api/selection", { selected: [...next] })
        .then((r) => {
          if (r.firstChannelSelected) track("first_channel_selected", { channel_count: next.size });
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

  // 서버가 직접 추가한 채널을 선택에도 넣지만, 아직 저장 대기 중인 토글이 있을 수 있으므로
  // 화면의 선택 상태를 기준으로 다시 저장한다.
  async function addChannel(e: FormEvent) {
    e.preventDefault();
    const input = addInput.trim();
    if (!input || adding) return;
    setAdding(true);
    setAddMessage(null);
    const res = await fetch("/api/channels/extra", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input }),
    }).catch(() => null);
    const body = res ? await res.json().catch(() => ({})) : {};
    setAdding(false);
    if (!res?.ok) return setAddMessage({ ok: false, text: body.message ?? "추가하지 못했습니다" });
    const ch = body.channel as Channel;
    setChannels((prev) => {
      const list = prev ?? [];
      return list.some((c) => c.id === ch.id) ? list : [...list, ch];
    });
    setAddInput("");
    setAddMessage({ ok: true, text: `${ch.title} 추가됨` });
    commit(new Set([...selectedRef.current, ch.id]));
  }

  async function removeExtra(c: Channel) {
    const res = await fetch(`/api/channels/extra?id=${encodeURIComponent(c.id)}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return setAddMessage({ ok: false, text: `${c.title} 삭제 실패` });
    setChannels((prev) => (prev ?? []).filter((x) => x.id !== c.id));
    setAddMessage({ ok: true, text: `${c.title} 삭제됨` });
    const next = new Set(selectedRef.current);
    next.delete(c.id);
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
              <a className="pill-outline" href="/api/auth/login" data-ga-placement="channels">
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
      <p className="page-desc">
        피드에 넣을 구독 채널을 체크하세요. 선택은 바로 저장됩니다. 구독하지 않은 채널은 아래에서 직접 추가할 수
        있습니다.
      </p>
      <form className="picker-bar add-channel" onSubmit={addChannel}>
        <input
          className="search"
          placeholder="채널 ID / URL / @handle"
          value={addInput}
          onChange={(e) => setAddInput(e.target.value)}
          aria-label="채널 ID, URL, @handle로 추가"
        />
        <button className="pill-btn" type="submit" disabled={adding || !addInput.trim()}>
          {adding ? "확인 중…" : "채널 추가"}
        </button>
        {addMessage && (
          <span className="saved-hint" role="status" style={addMessage.ok ? undefined : { color: "var(--danger, #d33)" }}>
            {addMessage.text}
          </span>
        )}
      </form>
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
          {loading ? "불러오는 중…" : <><RefreshIcon size={18} /> 구독 목록 다시 가져오기</>}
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
                <span className="channel-text">
                  <span className="channel-name" title={c.title}>
                    {c.title}
                  </span>
                  {c.extra && (
                    <span className="extra-badge" title="구독하지 않고 직접 추가한 채널">
                      직접 추가
                    </span>
                  )}
                </span>
                {c.extra && (
                  <>
                    <button
                      type="button"
                      className="extra-remove"
                      aria-label={`${c.title} 직접 추가 삭제`}
                      title="직접 추가 삭제"
                      onClick={(e) => {
                        e.preventDefault();
                        removeExtra(c);
                      }}
                    >
                      <CloseIcon size={18} />
                    </button>
                  </>
                )}
              </label>
            );
          })}
        </div>
      )}
    </main>
  );
}
