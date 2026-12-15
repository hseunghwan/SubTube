// youtube-nocookie.com 이 아니라 youtube.com 을 써야 브라우저의 YouTube 로그인(Premium)이 붙을 여지가 있다.
// referrerPolicy 를 빼면 YouTube 가 출처를 확인하지 못해 재생 오류(153)가 날 수 있다.
export function embedUrl(id: string, start?: number, opts?: { api?: boolean; controls?: boolean }): string {
  const t = start && start > 0 ? `&start=${Math.floor(start)}` : "";
  // api: IFrame Player API 로 재생/일시정지·영상 바꾸기를 하려면 enablejsapi 와 origin 이 있어야 한다.
  const api = opts?.api ? `&enablejsapi=1&origin=${encodeURIComponent(location.origin)}` : "";
  // controls=false: 시청 화면처럼 우리 컨트롤(PlayerControls)을 쓸 때. 주석·키보드도 끈다.
  const ui = opts?.controls === false ? "&controls=0&iv_load_policy=3&disablekb=1" : "";
  return `https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&playsinline=1${ui}${t}${api}`;
}

export const IFRAME_ALLOW =
  "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen";

export default function EmbedFrame({ id, title, start }: { id: string; title: string; start?: number }) {
  return (
    <iframe
      src={embedUrl(id, start)}
      title={title}
      allow={IFRAME_ALLOW}
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}
