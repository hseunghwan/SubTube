"use client";

import { useEffect, useState } from "react";
import { AutoThemeIcon, MoonIcon, SunIcon } from "./Icons";

type Theme = "system" | "light" | "dark";
const NEXT: Record<Theme, Theme> = { system: "dark", dark: "light", light: "system" };
const LABEL: Record<Theme, string> = { system: "기기 테마 사용", dark: "어두운 테마", light: "밝은 테마" };

export default function ThemeToggle({ variant = "icon" }: { variant?: "icon" | "guide" }) {
  const [theme, setTheme] = useState<Theme>("system");

  useEffect(() => {
    const t = document.documentElement.dataset.theme;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 첫 렌더 이후 저장된 테마와 동기화
    if (t === "light" || t === "dark") setTheme(t);
  }, []);

  function cycle() {
    const next = NEXT[theme];
    setTheme(next);
    try {
      if (next === "system") {
        delete document.documentElement.dataset.theme;
        localStorage.removeItem("theme");
      } else {
        document.documentElement.dataset.theme = next;
        localStorage.setItem("theme", next);
      }
    } catch {}
  }

  const Icon = theme === "dark" ? MoonIcon : theme === "light" ? SunIcon : AutoThemeIcon;
  if (variant === "guide") {
    // 가이드 하단 항목 모양(YouTube 가이드의 "모양: 기기 테마" 와 같은 자리)
    return (
      <button className="guide-entry" onClick={cycle} title="클릭해서 변경">
        <span className="ge-icon">
          <Icon />
        </span>
        <span className="ge-title">테마: {LABEL[theme]}</span>
      </button>
    );
  }
  return (
    <button className="icon-btn" onClick={cycle} title={`${LABEL[theme]} (클릭해서 변경)`} aria-label={`테마: ${LABEL[theme]}`}>
      <Icon />
    </button>
  );
}
