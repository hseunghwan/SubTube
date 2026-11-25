"use client";

import { useEffect, useState } from "react";

type Theme = "system" | "light" | "dark";
const NEXT: Record<Theme, Theme> = { system: "dark", dark: "light", light: "system" };
const ICON: Record<Theme, string> = { system: "◐", dark: "☾", light: "☀" };
const LABEL: Record<Theme, string> = { system: "시스템 테마", dark: "다크 모드", light: "라이트 모드" };

export default function ThemeToggle() {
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

  return (
    <button className="icon-btn" onClick={cycle} title={`${LABEL[theme]} (클릭해서 변경)`} aria-label={LABEL[theme]}>
      {ICON[theme]}
    </button>
  );
}
