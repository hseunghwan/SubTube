// youtube-nocookie.com 이 아니라 youtube.com 을 써야 브라우저의 YouTube 로그인(Premium)이 붙을 여지가 있다.
// referrerPolicy 를 빼면 YouTube 가 출처를 확인하지 못해 재생 오류(153)가 날 수 있다.
export function embedUrl(id: string, start?: number): string {
  const t = start && start > 0 ? `&start=${Math.floor(start)}` : "";
  return `https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&playsinline=1${t}`;
}

export default function EmbedFrame({ id, title, start }: { id: string; title: string; start?: number }) {
  return (
    <iframe
      src={embedUrl(id, start)}
      title={title}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}
