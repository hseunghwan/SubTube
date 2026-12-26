"use client";

import { apiMessage } from "./client";
import { t } from "./i18n";
import { findVideoId, SHARE_TEXT_KEY } from "./shareLink";
import { track } from "./track";
import type { Channel } from "./types";

/*
 * 공유받은 영상의 채널을 추가한다. 들어오는 길은 둘이다.
 * - 안드로이드 앱: 앱이 공유 인텐트를 브리지로 넘긴다(lib/androidApp.ts). 사용자가 공유 시트에서 골랐으므로 바로 추가한다.
 * - 설치한 PWA: /share?text=… 로 열린다. 아무 링크나 이 주소를 열 수 있으므로 화면에서 버튼을 눌러야 추가한다.
 */

export type ShareResult = { kind: "done" | "login" | "error"; text: string };

/** 채널이 새로 추가됐다(detail: Channel). 채널 선택 화면이 자기 목록에도 넣는다. */
export const CHANNEL_ADDED = "subtube-channel-added";

export async function addSharedChannel(text: string): Promise<ShareResult> {
  const video = findVideoId(text);
  if (!video) return { kind: "error", text: t("share.notVideo") };
  const res = await fetch("/api/channels/share", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ video }),
  }).catch(() => null);
  const body = res ? await res.json().catch(() => null) : null;
  if (!res || !body || body.error === "channel_unavailable") return { kind: "error", text: t("share.failed") };
  if (res.status === 401) return { kind: "login", text: t("share.signIn") };
  if (!res.ok) return { kind: "error", text: apiMessage(body, res.status) };
  const channel = body.channel as Channel;
  if (body.already) return { kind: "done", text: t("share.already", { name: channel.title }) };
  if (body.firstChannelSelected) track("first_channel_selected", { channel_count: 1 });
  window.dispatchEvent(new CustomEvent<Channel>(CHANNEL_ADDED, { detail: channel }));
  return { kind: "done", text: t("picker.added", { name: channel.title }) };
}

/* ---------- PWA: 공유 글은 탭 저장소에 둔다 ---------- */

const RESUME_KEY = "share-resume";

function session<T>(fn: (s: Storage) => T, fallback: T): T {
  try {
    return fn(sessionStorage);
  } catch {
    return fallback;
  }
}

export const sharedText = () => session((s) => s.getItem(SHARE_TEXT_KEY) ?? "", "");
export const clearShared = () => session((s) => [SHARE_TEXT_KEY, RESUME_KEY].forEach((k) => s.removeItem(k)), undefined);
/** 공유 화면에서 로그인하러 간다. 로그인이 끝나면 첫 화면에서 공유 화면으로 돌아온다. */
export const resumeAfterLogin = () => session((s) => s.setItem(RESUME_KEY, "1"), undefined);
/** 로그인하고 돌아왔으면 true(한 번만). */
export const takeResume = () =>
  session((s) => {
    const on = s.getItem(RESUME_KEY) === "1" && !!s.getItem(SHARE_TEXT_KEY);
    s.removeItem(RESUME_KEY);
    return on;
  }, false);
