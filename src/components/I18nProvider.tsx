"use client";

import { useEffect, useLayoutEffect } from "react";
import { applyDetectedLocale } from "@/lib/i18n";

/**
 * 하이드레이션(미리 그린 ko) 직후 기기 언어로 바꾼다.
 * 레이아웃의 인라인 스크립트가 ko 가 아닌 언어면 본문을 가려 두므로(data-i18n-pending),
 * 바뀐 언어로 다시 그린 다음 프레임에 가림을 푼다.
 */
export default function I18nProvider() {
  useLayoutEffect(applyDetectedLocale, []);
  useEffect(() => {
    const raf = requestAnimationFrame(() => delete document.documentElement.dataset.i18nPending);
    return () => cancelAnimationFrame(raf);
  }, []);
  return null;
}
