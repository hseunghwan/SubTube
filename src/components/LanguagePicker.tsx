"use client";

import { useEffect, useState } from "react";
import { chooseLocale, hasSavedLocale, useLocale, useT } from "@/lib/i18n";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/lib/locale";
import { GlobeIcon } from "./Icons";

const SYSTEM = "system";

/**
 * 계정 메뉴(로그인 전에는 ⋮ 메뉴)의 테마 항목 아래 언어 선택. 고른 언어는 이 기기(localStorage)에만 저장한다.
 * 메뉴 항목 위에 투명한 <select> 를 덮어 기기 기본 선택 창을 쓴다.
 */
export default function LanguagePicker() {
  const t = useT();
  const locale = useLocale();
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 첫 렌더 이후 저장된 선택과 동기화
    setSaved(hasSavedLocale());
  }, []);

  const label = t("language.label", { name: LOCALE_NAMES[locale] });
  return (
    <label className="menu-item lang-item">
      <GlobeIcon /> <span className="menu-label">{label}</span>
      <select
        className="lang-select"
        aria-label={label}
        value={saved ? locale : SYSTEM}
        onChange={(e) => {
          const v = e.target.value;
          chooseLocale(v === SYSTEM ? null : (v as Locale));
          setSaved(v !== SYSTEM);
        }}
      >
        <option value={SYSTEM}>{t("language.system")}</option>
        {LOCALES.map((l) => (
          <option key={l} value={l} lang={l}>
            {LOCALE_NAMES[l]}
          </option>
        ))}
      </select>
    </label>
  );
}
