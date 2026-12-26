// 다른 앱이 공유한 글에서 YouTube 영상 ID 를 찾는다. 브라우저와 테스트가 함께 쓴다.

/** 공유 글이 지나치게 길면 앞부분만 본다. */
export const MAX_SHARE_TEXT = 4000;

// 호스트 바로 앞이 주소의 일부이면(evil-youtube.com, a@youtube.com) 받지 않는다. 앞뒤에 붙은 한글 같은 글자는 괜찮다.
// lookbehind 는 오래된 Safari 에서 스크립트 전체를 깨뜨려서 쓰지 않는다.
const LINK = /(?:https?:\/\/|^|[^\w.\-@/:=%])(?:(youtu\.be)|(?:www\.|m\.|music\.)?youtube\.com)(\/[^\s<>"']*)/gi;
const SHORT_PATH = /^\/([\w-]{11})(?![\w-])/;
const VIDEO_PATH = /^\/(?:shorts|live|embed)\/([\w-]{11})(?![\w-])/i;
const WATCH_PATH = /^\/watch\/?\?(?:[^#]*&)?v=([\w-]{11})(?![\w-])/i;

/** 글에 처음 나오는 YouTube 영상 주소의 ID. 없으면 null. */
export function findVideoId(text: string): string | null {
  for (const [, short, path] of text.slice(0, MAX_SHARE_TEXT).matchAll(LINK)) {
    const m = short ? SHORT_PATH.exec(path) : (VIDEO_PATH.exec(path) ?? WATCH_PATH.exec(path));
    if (m) return m[1];
  }
  return null;
}

/** PWA 로 공유받은 글을 두는 sessionStorage 키 */
export const SHARE_TEXT_KEY = "share-text";

/**
 * <head> 에 넣는 스크립트. /share?text=… 의 공유 글을 탭 저장소로 옮기고 주소에서 지운다. 페이지 주소는 GA 와 Sentry 에
 * 실리므로 gtag 보다 먼저 돌아야 한다. 새로고침하거나 로그인하고 돌아와도 글이 남아 있다.
 */
export const shareScript = `try{if(location.pathname==="/share"&&location.search){var p=new URLSearchParams(location.search);sessionStorage.setItem(${JSON.stringify(SHARE_TEXT_KEY)},["url","text","title"].map(function(k){return p.get(k)||""}).join(" ").slice(0,${MAX_SHARE_TEXT}));history.replaceState(history.state,"","/share")}}catch(e){}`;
