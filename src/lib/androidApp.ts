/*
 * 안드로이드 앱(android/) 안에서만 쓰는 연결. 앱은 이 사이트 출처에만 window.SubtubeAndroid(WebMessageListener)를 넣고,
 * 브라우저에는 없으므로 아래 함수는 웹에서는 아무것도 하지 않는다.
 *
 *   페이지 → 앱: {"type":"playback","active":bool,"playing":bool} (재생 중일 때만 홈으로 나가면 PIP)
 *   앱 → 페이지: window 이벤트 "subtube:pip"(detail: bool, PIP 들어감/나옴), "subtube:cmd"(detail: "play"|"pause")
 */

type Bridge = { postMessage(message: string): void };

function bridge(): Bridge | null {
  if (typeof window === "undefined") return null;
  const b = (window as unknown as { SubtubeAndroid?: Bridge }).SubtubeAndroid;
  return b && typeof b.postMessage === "function" ? b : null;
}

export function isAndroidApp(): boolean {
  return bridge() !== null;
}

let last = "";
export function reportPlayback(active: boolean, playing: boolean) {
  const b = bridge();
  if (!b) return;
  const msg = JSON.stringify({ type: "playback", active, playing });
  if (msg === last) return;
  last = msg;
  b.postMessage(msg);
}
