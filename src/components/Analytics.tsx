"use client";

import { useEffect } from "react";
import { analyticsEnabled } from "@/lib/analytics";
import { flushAuthEvent, track } from "@/lib/track";

/**
 * 화면에 그리는 것은 없다. 로그인 직후의 sign_up/login 을 보내고, "Google 로그인" 버튼(data-ga-placement 가 붙은
 * /api/auth/login 링크) 클릭을 login_click 으로 보낸다. 권한 재승인 링크에는 data-ga-placement 를 붙이지 않는다.
 */
export default function Analytics() {
  useEffect(() => {
    if (!analyticsEnabled()) return;
    flushAuthEvent();
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[data-ga-placement]");
      if (!a) return;
      track("login_click", { method: "google", placement: a.getAttribute("data-ga-placement") ?? "" });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
