"use client";

import { analyticsEnabled, AUTH_EVENT_COOKIE, type PlaySurface } from "./analytics";

type Params = Record<string, string | number>;

/** GA4 이벤트 하나. 분석이 꺼져 있거나 gtag 가 없으면(차단 등) 아무것도 하지 않는다. */
export function track(name: string, params?: Params) {
  if (!analyticsEnabled() || typeof window === "undefined") return;
  const gtag = (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag;
  gtag?.("event", name, params ?? {});
}

/** OAuth 콜백이 남긴 일회용 표시를 읽고 지운 뒤 sign_up 또는 login 을 보낸다. */
export function flushAuthEvent() {
  if (!document.cookie.includes(`${AUTH_EVENT_COOKIE}=`)) return;
  const m = document.cookie.match(new RegExp(`(?:^|; )${AUTH_EVENT_COOKIE}=(sign_up|login)`));
  document.cookie = `${AUTH_EVENT_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`;
  if (m) track(m[1], { method: "google" });
}

let firstPlayAsked = false;

/** 재생이 시작될 때마다 video_play. 사용자가 직접 연 재생(피드 미리 재생 제외)이면 계정당 한 번 first_video_play 도. */
export function trackVideoPlay(surface: PlaySurface) {
  if (!analyticsEnabled()) return;
  track("video_play", { surface });
  if (surface === "feed_autoplay" || firstPlayAsked) return;
  firstPlayAsked = true;
  fetch("/api/milestone", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "first_video_play" }),
  })
    .then((r) => (r.ok ? r.json() : null))
    .then((r: { first?: boolean } | null) => {
      if (r?.first) track("first_video_play", { surface });
    })
    .catch(() => undefined);
}
