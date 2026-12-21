// 테마는 로그인한 사람만 고를 수 있다. 로그인 전에는 저장된 값이 있어도 무시하고 기기 테마를 따른다.

export type Theme = "system" | "light" | "dark";
export const THEME_KEY = "theme";
/** 서버가 data-session 을 붙이지 않는 페이지(/privacy 등)에서 첫 페인트 전에 로그인 여부를 짐작하는 표시. */
export const SIGNED_IN_KEY = "signedIn";

/**
 * <head> 에서 첫 페인트 전에 돌리는 스크립트. data-session(서버가 쿠키를 보고 붙인 표시)이 있으면 그것을,
 * 없으면 마지막으로 확인한 로그인 표시를 믿는다.
 */
export const themeScript = `try{var d=document.documentElement,s=d.dataset.session,t=localStorage.getItem("${THEME_KEY}");if((s==="1"||(s!=="0"&&localStorage.getItem("${SIGNED_IN_KEY}")==="1"))&&(t==="light"||t==="dark"))d.dataset.theme=t}catch(e){}`;

export function storedTheme(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === "light" || t === "dark") return t;
  } catch {}
  return "system";
}

/** 로그인 여부가 확인되면 부른다. 로그인 전이면 기기 테마로, 로그인했으면 저장된 테마로 맞춘다. */
export function syncThemeToSession(signedIn: boolean) {
  try {
    if (signedIn) localStorage.setItem(SIGNED_IN_KEY, "1");
    else localStorage.removeItem(SIGNED_IN_KEY);
  } catch {}
  const t = signedIn ? storedTheme() : "system";
  if (t === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}

export function saveTheme(t: Theme) {
  try {
    if (t === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, t);
  } catch {}
  if (t === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}
