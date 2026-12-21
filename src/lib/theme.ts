// 테마는 로그인 여부에 따라 따로 저장한다. 로그인 전에는 ⋮ 메뉴에서 고른 값(없으면 기기 테마),
// 로그인 뒤에는 계정 메뉴에서 고른 값을 쓴다. 로그아웃하면 다시 로그인 전 값을 따른다.

export type Theme = "system" | "light" | "dark";
/** 로그인했을 때의 테마. 예전부터 쓰던 키라 그대로 둔다. */
export const THEME_KEY = "theme";
/** 로그인 전 테마. 로그인 때 고른 값이 로그인 전 화면에 새지 않도록 따로 둔다. */
export const GUEST_THEME_KEY = "themeGuest";
/** 서버가 data-session 을 붙이지 않는 페이지(/privacy 등)에서 첫 페인트 전에 로그인 여부를 짐작하는 표시. */
export const SIGNED_IN_KEY = "signedIn";

const keyFor = (signedIn: boolean) => (signedIn ? THEME_KEY : GUEST_THEME_KEY);

/**
 * <head> 에서 첫 페인트 전에 돌리는 스크립트. data-session(서버가 쿠키를 보고 붙인 표시)이 있으면 그것을,
 * 없으면 마지막으로 확인한 로그인 표시를 믿고 그 상태의 테마를 적용한다.
 */
export const themeScript = `try{var d=document.documentElement,s=d.dataset.session,l=localStorage,i=s==="1"||(s!=="0"&&l.getItem("${SIGNED_IN_KEY}")==="1"),t=l.getItem(i?"${THEME_KEY}":"${GUEST_THEME_KEY}");if(t==="light"||t==="dark")d.dataset.theme=t}catch(e){}`;

function apply(t: Theme) {
  if (t === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}

export function storedTheme(signedIn: boolean): Theme {
  try {
    const t = localStorage.getItem(keyFor(signedIn));
    if (t === "light" || t === "dark") return t;
  } catch {}
  return "system";
}

/** 로그인 여부가 확인되면 부른다. 그 상태에서 고른 테마로 맞춘다. */
export function syncThemeToSession(signedIn: boolean) {
  try {
    if (signedIn) localStorage.setItem(SIGNED_IN_KEY, "1");
    else localStorage.removeItem(SIGNED_IN_KEY);
  } catch {}
  apply(storedTheme(signedIn));
}

export function saveTheme(t: Theme, signedIn: boolean) {
  try {
    if (t === "system") localStorage.removeItem(keyFor(signedIn));
    else localStorage.setItem(keyFor(signedIn), t);
  } catch {}
  apply(t);
}
