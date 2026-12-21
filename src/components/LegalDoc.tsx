"use client";

import { useEffect } from "react";
import { useLocale } from "@/lib/i18n";
import { legalLocale } from "@/lib/locale";

/**
 * 법률 문서는 한국어판과 영어판만 둔다. 한국어 화면이면 한국어판, 나머지 언어는 영어판을 보여 준다.
 * 법률 문구는 기계 번역하지 않는다.
 */
export default function LegalDoc({ ko, en, title }: { ko: React.ReactNode; en: React.ReactNode; title: { ko: string; en: string } }) {
  const lang = legalLocale(useLocale());
  useEffect(() => {
    document.title = `${title[lang]} · SubTube`;
  }, [lang, title]);
  return (
    <main className="doc-page" lang={lang}>
      {lang === "ko" ? ko : en}
    </main>
  );
}
