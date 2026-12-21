"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getJson } from "@/lib/client";
import { t as tPlain, useT } from "@/lib/i18n";
import { shareVideo, toast, writeJson } from "@/lib/toast";
import type { Video } from "@/lib/types";
import { useData } from "./DataProvider";
import { BookmarkIcon, CheckIcon, ClockIcon, GlobeIcon, LinkIcon, LockIcon, MoreVertIcon, PlusIcon, ShareIcon } from "./Icons";

/**
 * 카드 더보기(⋮) 메뉴: YouTube 앱 메뉴 중 세 가지만, 같은 순서·아이콘으로.
 *   나중에 볼 동영상에 저장(시계) · 재생목록에 저장(책갈피) · 공유(화살표)
 * 좁은 화면/터치는 떠 있는 둥근 시트(mweb .YtmBottomSheetOverlayRendererContainer: radius 20px, margin 0 8px 24px,
 * max-width 400px), 넓은 화면은 버튼 옆 팝업 메뉴.
 */
export default function VideoMenu({ video }: { video: Video }) {
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [saving, setSaving] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const t = useT();

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e instanceof MouseEvent && ref.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    window.addEventListener("scroll", close, { passive: true });
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
      window.removeEventListener("scroll", close);
    };
  }, [open]);

  async function watchLater() {
    setOpen(false);
    if (saving) return;
    setSaving(true);
    const r = await writeJson<{ title: string; already: boolean }>("/api/watch-later", "POST", { videoId: video.id });
    setSaving(false);
    // YouTube WL 은 API 로 넣을 수 없어 내 비공개 재생목록 '나중에 볼'에 저장한다.
    if (r) toast(tPlain(r.already ? "menu.alreadyIn" : "menu.savedTo", { name: r.title }));
  }

  return (
    <div className="vmenu" ref={ref}>
      <button
        type="button"
        className="icon-btn vmenu-btn"
        aria-label={t("menu.label")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((o) => !o);
        }}
      >
        <MoreVertIcon />
      </button>
      {open && (
        <>
          <div className="vmenu-scrim" onClick={() => setOpen(false)} />
          <div className="vmenu-pop" role="menu">
            <button type="button" role="menuitem" className="vmenu-item" onClick={watchLater}>
              <ClockIcon />
              <span>
                {t("menu.watchLater")}
                <small>{t("menu.watchLaterNote")}</small>
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="vmenu-item"
              onClick={() => {
                setOpen(false);
                setSheet(true);
              }}
            >
              <BookmarkIcon />
              <span>{t("menu.saveToPlaylist")}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="vmenu-item"
              onClick={() => {
                setOpen(false);
                shareVideo(video.id, video.title);
              }}
            >
              <ShareIcon />
              <span>{t("menu.share")}</span>
            </button>
          </div>
        </>
      )}
      {sheet && <PlaylistSheet video={video} onClose={() => setSheet(false)} />}
    </div>
  );
}

type Item = { id: string; title: string; privacy: string; count: number; contains: boolean };

/** '재생목록에 저장' 시트: 내 재생목록 체크로 넣기/빼기 + 새 재생목록 만들기(YouTube 앱 시트 모양). */
export function PlaylistSheet({ video, onClose }: { video: Video; onClose: () => void }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [privacy, setPrivacy] = useState("private");
  const t = useT();
  const mock = useData().status?.mode === "mock";

  // error 는 오류 코드만 둔다(need_scope, quota_exceeded, 그 밖). 화면에는 HTTP·API 원문을 보이지 않는다.
  const load = useCallback(() => {
    setError(null);
    getJson<{ items: Item[] }>(`/api/playlists?video=${video.id}`).then((r) => {
      if (r.ok) setItems(r.data.items);
      else setError(r.status === 403 ? "need_scope" : r.code);
    });
  }, [video.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 시트를 열 때 1회 로드
    if (!mock) load();
  }, [load, mock]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function toggle(p: Item) {
    if (busy) return;
    setBusy(p.id);
    const r = await writeJson<{ contains: boolean; already?: boolean }>(
      "/api/playlists/item",
      p.contains ? "DELETE" : "POST",
      { playlistId: p.id, videoId: video.id },
      p.contains ? "toast.removeFailed" : "toast.saveFailed",
    );
    setBusy(null);
    if (!r) return;
    const delta = r.already ? 0 : r.contains ? 1 : -1;
    setItems((xs) => xs?.map((x) => (x.id === p.id ? { ...x, contains: r.contains, count: x.count + delta } : x)) ?? xs);
    toast(tPlain(r.already ? "menu.alreadyIn" : r.contains ? "menu.savedTo" : "menu.removedFrom", { name: p.title }));
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const name = title.trim();
    if (!name || busy) return;
    setBusy("new");
    const r = await writeJson<{ playlist: Item }>("/api/playlists", "POST", { title: name, privacy, videoId: video.id });
    setBusy(null);
    if (!r) return;
    setItems((xs) => [r.playlist, ...(xs ?? [])]);
    setCreating(false);
    setTitle("");
    toast(tPlain("menu.savedTo", { name }));
  }

  return (
    <div className="sheet-layer" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={t("menu.saveToPlaylist")} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-title">{t("menu.saveToPlaylist")}</div>
        {mock ? (
          <div className="sheet-note">{t("menu.mockUnavailable")}</div>
        ) : error === "need_scope" ? (
          <div className="sheet-note">
            {t("menu.needScope")}{" "}
            <a className="pill-btn" href="/api/auth/login">
              {t("feed.grant")}
            </a>
          </div>
        ) : error ? (
          <div className="sheet-note">
            {error === "quota_exceeded" ? t("apiError.quota_exceeded") : t("menu.loadFailed")}{" "}
            <button type="button" className="pill-btn" onClick={load}>
              {t("common.retry")}
            </button>
          </div>
        ) : !items ? (
          <div className="sheet-note" role="status">
            <span className="spinner" /> {t("menu.loading")}
          </div>
        ) : items.length === 0 ? (
          <div className="sheet-note">{t("menu.empty")}</div>
        ) : (
          <ul className="sheet-list">
            {items.map((p) => (
              <li key={p.id}>
                <button type="button" className="sheet-row" onClick={() => toggle(p)} aria-pressed={p.contains} disabled={busy === p.id}>
                  <span className={`sheet-check${p.contains ? " on" : ""}`}>{p.contains && <CheckIcon size={18} />}</span>
                  <span className="sheet-row-title">{p.title}</span>
                  <span className="sheet-row-privacy" title={t(p.privacy === "public" ? "menu.public" : p.privacy === "unlisted" ? "menu.unlisted" : "menu.private")}>
                    {p.privacy === "public" ? <GlobeIcon size={20} /> : p.privacy === "unlisted" ? <LinkIcon size={20} /> : <LockIcon size={20} />}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {creating ? (
          <form className="sheet-create" onSubmit={create}>
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("menu.playlistName")}
              maxLength={150}
              aria-label={t("menu.newPlaylistName")}
            />
            <select value={privacy} onChange={(e) => setPrivacy(e.target.value)} aria-label={t("menu.visibility")}>
              <option value="private">{t("menu.private")}</option>
              <option value="unlisted">{t("menu.unlisted")}</option>
              <option value="public">{t("menu.public")}</option>
            </select>
            <button type="submit" className="pill-btn dark" disabled={!title.trim() || busy === "new"}>
              {t("menu.create")}
            </button>
          </form>
        ) : (
          <button type="button" className="sheet-new" onClick={() => setCreating(true)} disabled={!items || mock}>
            <PlusIcon /> {t("menu.newPlaylist")}
          </button>
        )}
      </div>
    </div>
  );
}
