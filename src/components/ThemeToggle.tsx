"use client";

import { useEffect, useState } from "react";
import { saveTheme, type Theme } from "@/lib/theme";
import { useT, type MessageKey } from "@/lib/i18n";
import { AutoThemeIcon, MoonIcon, SunIcon } from "./Icons";

const NEXT: Record<Theme, Theme> = { system: "dark", dark: "light", light: "system" };
const LABEL: Record<Theme, MessageKey> = { system: "theme.system", dark: "theme.dark", light: "theme.light" };

/** signedIn: 로그인했으면 계정 메뉴 테마, 아니면 로그인 전(⋮ 메뉴) 테마를 바꾼다. */
export default function ThemeToggle({ variant = "icon", signedIn }: { variant?: "icon" | "menu"; signedIn: boolean }) {
  const [theme, setTheme] = useState<Theme>("system");
  const t = useT();
  const name = t(LABEL[theme]);

  useEffect(() => {
    const t = document.documentElement.dataset.theme;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 첫 렌더 이후 저장된 테마와 동기화
    if (t === "light" || t === "dark") setTheme(t);
  }, []);

  function cycle() {
    const next = NEXT[theme];
    setTheme(next);
    saveTheme(next, signedIn);
  }

  const Icon = theme === "dark" ? MoonIcon : theme === "light" ? SunIcon : AutoThemeIcon;
  if (variant === "menu") {
    // 계정 메뉴 항목 모양(YouTube 계정 메뉴의 "모양: 기기 테마" 와 같은 자리)
    return (
      <button className="menu-item" role="menuitem" onClick={cycle} title={t("theme.clickToChange")}>
        <Icon /> <span className="menu-label">{t("theme.label", { name })}</span>
      </button>
    );
  }
  return (
    <button className="icon-btn" onClick={cycle} title={t("theme.iconTitle", { name })} aria-label={t("theme.label", { name })}>
      <Icon />
    </button>
  );
}
