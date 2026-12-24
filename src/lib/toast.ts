"use client";

import { t, type MessageKey } from "./i18n";

export type ToastMsg = { text: string; action?: { label: string; href: string } };

/** 화면 아래 스낵바 한 줄(YouTube .ytSnackbarContainerOpened). Toaster 가 받아서 보여 준다. */
export function toast(text: string, action?: ToastMsg["action"]) {
  window.dispatchEvent(new CustomEvent<ToastMsg>("subtube-toast", { detail: { text, action } }));
}

/** 쓰기 API 공통 처리: 권한이 부족하면 재승인 링크를, 그 밖의 실패는 failKey 문구를 띄운다. */
export async function writeJson<T>(
  url: string,
  method: "POST" | "DELETE",
  body?: unknown,
  failKey: MessageKey = "toast.saveFailed",
): Promise<T | null> {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  const data = res ? await res.json().catch(() => ({})) : {};
  if (res?.ok) return data as T;
  if (data?.error === "need_scope") toast(t("apiError.need_scope"), { label: t("feed.grant"), href: "/api/auth/login" });
  else if (data?.error === "quota_exceeded") toast(t("apiError.quota_exceeded"));
  else if (data?.error === "no_channel") toast(t("apiError.no_channel"));
  else toast(t(failKey));
  return null;
}

export const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

/** YouTube 앱처럼 시스템 공유 시트, 안 되면 링크 복사. */
export async function shareVideo(id: string, title: string) {
  const url = watchUrl(id);
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast(t("toast.linkCopied"));
  } catch {
    toast(t("toast.copyFailed", { url }));
  }
}
