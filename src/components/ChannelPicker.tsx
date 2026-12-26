"use client";

/* eslint-disable @next/next/no-img-element -- 채널 아바타는 yt3.ggpht.com 원본을 쓴다 */
import Link from "next/link";
import { type FormEvent, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { apiMessage, getJson, putJson } from "@/lib/client";
import { formatDateTime } from "@/lib/format";
import { t as tPlain, useT } from "@/lib/i18n";
import { CHANNEL_ADDED } from "@/lib/share";
import { track } from "@/lib/track";
import type { Channel } from "@/lib/types";
import { useData } from "./DataProvider";
import { CloseIcon, RefreshIcon } from "./Icons";

type ChannelsResponse = { channels: Channel[]; selected: string[]; fetchedAt: number };

const withChannels = (list: Channel[], more: Channel[]) => [...list, ...more.filter((m) => !list.some((c) => c.id === m.id))];

export default function ChannelPicker() {
  const { reload, setSelectedLocal } = useData();
  const [channels, setChannels] = useState<Channel[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [onlySelected, setOnlySelected] = useState(false);
  const [error, setError] = useState<{ login: boolean; code: string } | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [loading, setLoading] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedRef = useRef(selected);
  const [addInput, setAddInput] = useState("");
  const [adding, setAdding] = useState(false);
  const [addMessage, setAddMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const t = useT();
  // 목록을 받기 전에 공유로 추가된 채널. 받은 목록이 추가 전 것일 수 있어 함께 넣는다.
  const early = useRef<Channel[]>([]);
  const ready = useRef(false);

  async function load(refresh: boolean) {
    setLoading(true);
    const r = await getJson<ChannelsResponse>(`/api/channels${refresh ? "?refresh=1" : ""}`);
    setLoading(false);
    if (!r.ok) return setError({ login: r.status === 401, code: r.code });
    setError(null);
    const added = early.current;
    early.current = [];
    ready.current = true;
    setChannels(withChannels(r.data.channels, added));
    selectedRef.current = new Set([...r.data.selected, ...added.map((c) => c.id)]);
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

  // 공유로 추가된 채널을 화면의 선택에도 넣는다. 저장 대기 중인 토글이 이 채널을 지우지 않게 다시 저장한다.
  const onAdded = useEffectEvent((e: Event) => {
    const ch = (e as CustomEvent<Channel>).detail;
    if (!ready.current) return void early.current.push(ch);
    setChannels((prev) => withChannels(prev ?? [], [ch]));
    commit(new Set([...selectedRef.current, ch.id]));
  });
  useEffect(() => {
    const on = (e: Event) => onAdded(e);
    window.addEventListener(CHANNEL_ADDED, on);
    return () => window.removeEventListener(CHANNEL_ADDED, on);
  }, []);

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
    if (!res?.ok) return setAddMessage({ ok: false, text: res ? apiMessage(body, res.status) : tPlain("picker.addFailed") });
    const ch = body.channel as Channel;
    setChannels((prev) => withChannels(prev ?? [], [ch]));
    setAddInput("");
    setAddMessage({ ok: true, text: tPlain("picker.added", { name: ch.title }) });
    commit(new Set([...selectedRef.current, ch.id]));
  }

  async function removeExtra(c: Channel) {
    const res = await fetch(`/api/channels/extra?id=${encodeURIComponent(c.id)}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return setAddMessage({ ok: false, text: tPlain("picker.removeFailed", { name: c.title }) });
    setChannels((prev) => (prev ?? []).filter((x) => x.id !== c.id));
    setAddMessage({ ok: true, text: tPlain("picker.removed", { name: c.title }) });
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
          <h2>{error.login ? t("auth.signInTitle") : t("picker.loadFailed")}</h2>
          {error.login ? t("picker.signInBody") : error.code === "quota_exceeded" ? t("apiError.quota_exceeded") : t("picker.loadFailedHint")}
          <div style={{ marginTop: 16 }}>
            {error.login ? (
              <a className="pill-outline" href="/api/auth/login" data-ga-placement="channels">
                {t("auth.signIn")}
              </a>
            ) : (
              <button className="pill-btn" onClick={() => load(true)} disabled={loading}>
                {loading ? t("picker.loading") : <><RefreshIcon size={18} /> {t("picker.refetch")}</>}
              </button>
            )}
          </div>
        </div>
      </main>
    );
  }

  const saveText = { idle: "", saving: t("picker.saving"), saved: t("picker.saved"), error: t("picker.saveFailed") }[saveState];

  return (
    <main className="picker">
      <h1 className="page-title">{t("mini.channels")}</h1>
      <p className="page-desc">
        {t("picker.desc")}
      </p>
      <form className="picker-bar add-channel" onSubmit={addChannel}>
        <input
          className="search"
          placeholder={t("picker.addPlaceholder")}
          value={addInput}
          onChange={(e) => setAddInput(e.target.value)}
          aria-label={t("picker.addLabel")}
          title={t("picker.addLabel")}
        />
        <button className="pill-btn" type="submit" disabled={adding || !addInput.trim()}>
          {adding ? t("picker.checking") : t("picker.add")}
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
          placeholder={t("picker.search")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t("picker.search")}
        />
        <button className="chip" aria-pressed={onlySelected} onClick={() => setOnlySelected((v) => !v)}>
          {t("picker.onlySelected")}
        </button>
        <button className="pill-btn" onClick={() => setShown(true)} disabled={!shown.length}>
          {t("picker.selectShown")}
        </button>
        <button className="pill-btn" onClick={() => setShown(false)} disabled={!shown.length}>
          {t("picker.clearAll")}
        </button>
        <button className="pill-btn" onClick={() => load(true)} disabled={loading} title={t("picker.refetch")}>
          {loading ? t("picker.loading") : <><RefreshIcon size={18} /> {t("picker.refetch")}</>}
        </button>
        <span className="count">
          {channels ? t("picker.count", { n: selected.size, total: channels.length }) : ""} <span className="saved-hint">{saveText}</span>
          {selected.size > 0 && (
            <>
              {" "}
              · <Link href="/" style={{ color: "var(--accent)" }}>{t("picker.viewFeed")} →</Link>
            </>
          )}
        </span>
      </div>
      {fetchedAt && (
        <p className="saved-hint" style={{ margin: "0 0 12px" }}>
          {t("picker.fetchedAt", { time: formatDateTime(fetchedAt) })}
        </p>
      )}

      {!channels ? (
        <div className="empty">{t("picker.loading")}</div>
      ) : shown.length === 0 ? (
        <div className="empty">{channels.length ? t("picker.noMatch") : t("picker.noSubs")}</div>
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
                    <span className="extra-badge" title={t("picker.extraTitle")}>
                      {t("picker.extra")}
                    </span>
                  )}
                </span>
                {c.extra && (
                  <>
                    <button
                      type="button"
                      className="extra-remove"
                      aria-label={t("picker.removeExtraNamed", { name: c.title })}
                      title={t("picker.removeExtra")}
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
