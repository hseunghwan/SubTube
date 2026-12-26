import type { MetadataRoute } from "next";
import type { Locale } from "./locale";

// 언어별 웹 앱 매니페스트. 기본 /manifest.webmanifest 는 미리 그린 언어(ko)이고,
// 클라이언트가 언어를 정하면 <link rel="manifest"> 를 /manifests/<언어>.webmanifest 로 바꾼다.
export function buildManifest(lang: Locale, text: { description: string; channels: string }): MetadataRoute.Manifest {
  return {
    name: "SubTube",
    short_name: "SubTube",
    description: text.description,
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#0f0f0f",
    theme_color: "#ff0033",
    lang,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // 설치한 PWA 를 공유 대상으로. 아무 링크나 이 주소를 열 수 있으므로 /share 는 버튼을 눌러야 추가한다(components/Share.tsx).
    share_target: { action: "/share", method: "GET", params: { title: "title", text: "text", url: "url" } },
    shortcuts: [{ name: text.channels, url: "/channels", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] }],
  };
}

export const manifestPath = (l: Locale) => `/manifests/${l}.webmanifest`;
