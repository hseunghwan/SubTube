"use client";

import { useLocale } from "@/lib/i18n";
import { legalLocale } from "@/lib/locale";

/**
 * 법률 문서는 한국어판과 영어판만 둔다. 한국어 화면이면 한국어판, 나머지 언어는 영어판을 보여 준다.
 * 법률 문구는 기계 번역하지 않는다.
 */
export default function LegalDoc({ ko, en, title }: { ko: React.ReactNode; en: React.ReactNode; title: { ko: string; en: string } }) {
  const lang = legalLocale(useLocale());
  return (
    <main className="doc-page" lang={lang}>
      {/* 탭 제목도 본문 언어를 따른다. metadata 의 title 은 늘 한국어로 되돌아가므로 페이지에서 비워 둔다. */}
      <title>{`${title[lang]} · SubTube`}</title>
      {lang === "ko" ? ko : en}
    </main>
  );
}
