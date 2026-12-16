// YouTube Data API 할당량 계측. 이 서버가 프로젝트의 유일한 호출자이므로 여기서 센 값이 그날 쓴 양이다(콘솔과 거의 같다).
// 할당량은 태평양 시간 자정에 초기화되므로 날짜도 그 기준으로 나눈다. node 내장 모듈만 쓴다.

export type Method = "GET" | "POST" | "DELETE";

/**
 * 호출 한 번의 비용(공식 문서의 Quota impact). 이 앱이 쓰는 읽기(list, getRating)는 1, 쓰기(videos.rate,
 * playlistItems.insert/delete, playlists.insert)는 50 이다. search.list(100)는 쓰지 않는다.
 */
export function unitCost(method: Method): number {
  return method === "GET" ? 1 : 50;
}

const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" });
export const quotaDay = (now = Date.now()) => dayFormat.format(now);

export type QuotaDay = { day: string; units: number; byOp: Record<string, number> };

export class QuotaMeter {
  private current: QuotaDay;
  constructor(saved?: QuotaDay, now = Date.now()) {
    this.current = saved && saved.day === quotaDay(now) ? saved : { day: quotaDay(now), units: 0, byOp: {} };
  }

  add(method: Method, pathname: string, now = Date.now()): number {
    const day = quotaDay(now);
    if (day !== this.current.day) this.current = { day, units: 0, byOp: {} };
    const units = unitCost(method);
    const op = `${method} ${pathname}`;
    this.current.units += units;
    this.current.byOp[op] = (this.current.byOp[op] ?? 0) + units;
    return units;
  }

  today(now = Date.now()): QuotaDay {
    return this.current.day === quotaDay(now) ? this.current : { day: quotaDay(now), units: 0, byOp: {} };
  }
}
