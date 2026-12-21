"use client";

import { useEffect, useState } from "react";
import { saveTheme, type Theme } from "@/lib/theme";
import { AutoThemeIcon, MoonIcon, SunIcon } from "./Icons";

const NEXT: Record<Theme, Theme> = { system: "dark", dark: "light", light: "system" };
const LABEL: Record<Theme, string> = { system: "기기 테마 사용", dark: "어두운 테마", light: "밝은 테마" };

/** signedIn: 로그인했으면 계정 메뉴 테마, 아니면 로그인 전(⋮ 메뉴) 테마를 바꾼다. */
export default function ThemeToggle({ variant = "icon", signedIn }: { variant?: "icon" | "menu"; signedIn: boolean }) {
  const [theme, setTheme] = useState<Theme>("system");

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
      <button className="menu-item" role="menuitem" onClick={cycle} title="클릭해서 변경">
        <Icon /> <span className="menu-label">테마: {LABEL[theme]}</span>
      </button>
    );
  }
  return (
    <button className="icon-btn" onClick={cycle} title={`${LABEL[theme]} (클릭해서 변경)`} aria-label={`테마: ${LABEL[theme]}`}>
      <Icon />
    </button>
  );
}
