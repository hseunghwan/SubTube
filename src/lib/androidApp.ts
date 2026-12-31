/*
 * 안드로이드 앱(android/) 안에서만 쓰는 연결. 앱은 이 사이트 출처에만 window.SubtubeAndroid(WebMessageListener)를 넣고,
 * 브라우저에는 없으므로 아래 함수는 웹에서는 아무것도 하지 않는다.
 *
 *   페이지 → 앱: {"type":"playback","active":bool,"playing":bool} (재생 중일 때만 홈으로 나가면 PIP)
 *   페이지 → 앱: {"type":"share-take"} 받은 공유가 있으면 달라, {"type":"share-done","id"} 처리를 끝냈다(앱이 지운다)
 *   앱 → 페이지(답장): {"type":"share","id","text"}. 새 공유가 오면 window 이벤트 "subtube:share" 로 가져가라고 알린다
 *   앱 → 페이지: window 이벤트 "subtube:pip"(detail: bool, PIP 들어감/나옴), "subtube:cmd"(detail: "play"|"pause")
 */

type Bridge = { postMessage(message: string): void; onmessage?: ((e: { data: unknown }) => void) | null };

function bridge(): Bridge | null {
  if (typeof window === "undefined") return null;
  const b = (window as unknown as { SubtubeAndroid?: Bridge }).SubtubeAndroid;
  return b && typeof b.postMessage === "function" ? b : null;
}

export function isAndroidApp(): boolean {
  return bridge() !== null;
}

// 백그라운드에서 소리를 이어 가는지는 앱이 정한다(android/ MainActivity): 백그라운드로 가도 pause 를
// 보내지 않는다(Chromium 은 창이 가려진 정도로는 미디어를 정지하지 않는다). 그래서 이 페이지는
// visibilitychange 로 스스로 멈추지 않는다(화면이 꺼지면 Chromium 이 알아서止이지만, 화면이 켜진 채
// 가려진 상태에서는 멈추지 않는다).
let last = "";
export function reportPlayback(active: boolean, playing: boolean) {
  const b = bridge();
  if (!b) return;
  const msg = JSON.stringify({ type: "playback", active, playing });
  if (msg === last) return;
  last = msg;
  b.postMessage(msg);
}

/**
 * 앱이 받은 공유를 넘겨받는다. 공유를 모르는 예전 앱은 답하지 않는다. handle 이 true 를 주면 끝난 것이고,
 * false(로그인 필요)면 앱이 들고 있다가 다음에 열리는 페이지가 다시 가져간다.
 */
export function onAppShare(handle: (text: string) => Promise<boolean>): () => void {
  const b = bridge();
  if (!b) return () => {};
  const seen = new Set<string>();
  b.onmessage = async (e) => {
    let m: { type?: unknown; id?: unknown; text?: unknown };
    try {
      m = JSON.parse(String(e.data));
    } catch {
      return;
    }
    if (m.type !== "share" || typeof m.id !== "string" || typeof m.text !== "string" || seen.has(m.id)) return;
    seen.add(m.id);
    if (await handle(m.text)) b.postMessage(JSON.stringify({ type: "share-done", id: m.id }));
  };
  const take = () => b.postMessage(JSON.stringify({ type: "share-take" }));
  window.addEventListener("subtube:share", take);
  take();
  return () => {
    window.removeEventListener("subtube:share", take);
    b.onmessage = null;
  };
}
