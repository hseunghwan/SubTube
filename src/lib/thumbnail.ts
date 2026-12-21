// i.ytimg.com 영상 썸네일 크기. 같은 영상 ID로 이름만 바꿔 부르므로 API 호출이 늘지 않는다.
// hq·sd는 4:3에 위아래 검은 띠가 있어 .thumb의 object-fit: cover로 16:9만 남긴다.
// Shorts도 같은 크기들이 16:9(양옆 흐림)로 나와서 피드 카드에 그대로 맞는다.
export const THUMB_LADDER = [
  { name: "mqdefault", width: 320 },
  { name: "hqdefault", width: 480 },
  { name: "sddefault", width: 640 },
  { name: "maxresdefault", width: 1280 },
] as const;

export const TOP_LEVEL = THUMB_LADDER.length - 1;
/** 이 단계(sddefault)부터는 영상에 따라 없을 수 있다. */
export const MAY_BE_MISSING = 2;

const YTIMG = /^https:\/\/i\d?\.ytimg\.com\/vi(?:_webp)?\/([\w-]{6,})\/[\w]+\.(?:jpg|webp)(?:\?.*)?$/;

/** i.ytimg.com 썸네일 URL이면 영상 ID, 아니면(목업 data: URL 등) null. */
export function ytThumbId(url: string): string | null {
  return YTIMG.exec(url)?.[1] ?? null;
}

export function thumbUrl(id: string, level: number): string {
  return `https://i.ytimg.com/vi/${id}/${THUMB_LADDER[level].name}.jpg`;
}

/** level 이하 크기만 담은 srcset. 브라우저가 표시 크기 × 픽셀 밀도에 맞는 하나를 고른다. */
export function thumbSrcSet(id: string, maxLevel: number): string {
  return THUMB_LADDER.slice(0, maxLevel + 1)
    .map((t, i) => `${thumbUrl(id, i)} ${t.width}w`)
    .join(", ");
}

/** 불러온 URL의 크기 단계. 모르는 URL이면 -1. */
export function levelOf(url: string): number {
  return THUMB_LADDER.findIndex((t) => url.includes(`/${t.name}.`));
}

/** 없는 크기를 부르면 i.ytimg.com이 404와 함께 120x90 회색 기본 이미지를 준다. */
export function isMissingThumb(naturalWidth: number, naturalHeight: number): boolean {
  return naturalWidth === 120 && naturalHeight === 90;
}

/** 실패한 URL을 보고 다음에 허용할 최대 단계. 바꿀 게 없거나 더 낮출 수 없으면 null. */
export function fallbackLevel(failedUrl: string, current: number): number | null {
  const failed = levelOf(failedUrl);
  if (failed > current) return null; // 이미 낮춘 뒤 늦게 온 실패
  const next = (failed < 0 ? current : failed) - 1;
  return next >= 0 ? next : null;
}
