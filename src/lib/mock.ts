import type { Channel, Video } from "./types";

// 키 없이 화면 구조를 보기 위한 가상 데이터. 실제 채널/영상이 아니다.
const CHANNELS: [string, string, number][] = [
  ["mock-dev", "개발자 노트", 210],
  ["mock-econ", "오늘의 경제 브리핑", 25],
  ["mock-sci", "과학 한 스푼", 160],
  ["mock-design", "디자인 클리닉", 320],
  ["mock-history", "역사 읽기", 35],
  ["mock-ai", "AI 리서치 요약", 270],
  ["mock-cook", "10분 집밥", 15],
  ["mock-game", "게임 하이라이트", 0],
  ["mock-music", "플레이리스트 라디오", 290],
  ["mock-vlog", "주말 브이로그", 190],
  ["mock-car", "자동차 리뷰", 200],
  ["mock-book", "북 리뷰 채널", 45],
];

const TOPICS = [
  "처음부터 다시 배우는",
  "10분 만에 정리하는",
  "실무에서 바로 쓰는",
  "아무도 알려주지 않던",
  "2026년 기준",
  "한 번에 이해하는",
];
const SUBJECTS = ["핵심 개념", "최신 동향", "자주 하는 실수", "입문 가이드", "심화 분석", "Q&A 모음"];

// 목업 재생용 샘플: Blender 재단의 공개 단편 'Big Buck Bunny'.
export const MOCK_PLAYBACK_VIDEO_ID = "aqz-KE-bpKQ";

function avatar(title: string, hue: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="88" height="88"><rect width="88" height="88" fill="hsl(${hue},55%,45%)"/><text x="44" y="56" font-family="sans-serif" font-size="36" fill="#fff" text-anchor="middle">${title[0]}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function thumb(hue: number, n: number): string {
  const h2 = (hue + 40 + n * 13) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},60%,40%)"/><stop offset="1" stop-color="hsl(${h2},65%,25%)"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/><circle cx="${60 + ((n * 47) % 200)}" cy="90" r="${30 + (n % 4) * 10}" fill="rgba(255,255,255,0.12)"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function mockChannels(): Channel[] {
  return CHANNELS.map(([id, title, hue]) => ({ id, title, thumbnail: avatar(title, hue) }));
}

export function mockVideos(channelIds: string[]): Video[] {
  const now = Date.now();
  const out: Video[] = [];
  CHANNELS.forEach(([id, title, hue], ci) => {
    if (!channelIds.includes(id)) return;
    for (let n = 0; n < 6; n++) {
      const seed = ci * 7 + n * 3;
      const isShort = n % 4 === 3;
      out.push({
        id: `${id}-${n}`,
        channelId: id,
        channelTitle: title,
        title: isShort
          ? `${SUBJECTS[seed % SUBJECTS.length]} 30초 요약 #shorts`
          : `${TOPICS[seed % TOPICS.length]} ${SUBJECTS[(seed + 1) % SUBJECTS.length]} (${title})`,
        publishedAt: new Date(now - (ci * 5 + n * 19 + 1) * 3600_000 * (1 + (n % 3))).toISOString(),
        thumbnail: thumb(hue, n),
        views: ((seed * 7919) % 900_000) + 1200,
        durationSec: isShort ? 35 + seed : 180 + ((seed * 131) % 3000),
        isShort,
        description: `목업 영상 설명입니다. 실제 모드에서는 채널 RSS의 영상 설명이 여기에 표시됩니다.\n\n${title} 채널의 ${n + 1}번째 가상 영상.`,
      });
    }
  });
  return out;
}
