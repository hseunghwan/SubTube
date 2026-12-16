const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

/**
 * 영상 정보(videos.list)를 다시 받을 때까지의 시간. 길이와 라이브 여부는 올린 뒤 거의 바뀌지 않고 조회수는 RSS 가 더 자주
 * 알려 주므로, 오래된 영상일수록 오래 둔다. 라이브(방송 중·예정)는 상태가 바뀌니 짧게 둔다.
 */
export function detailTtlMs(publishedAt: string, d: { isLive: boolean }, now = Date.now()): number {
  if (d.isLive) return 10 * MIN;
  const age = now - Date.parse(publishedAt);
  if (!(age >= DAY)) return 60 * MIN;
  if (age < 30 * DAY) return DAY;
  return 7 * DAY;
}
