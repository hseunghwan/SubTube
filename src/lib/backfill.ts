// 검색 색인 백필: 채널의 업로드 재생목록(playlistItems.list, 50개당 1 unit)을 끝까지 받아 색인에 넣는다.
// 종류별 자동 재생목록(UULF 일반 영상, UUSH Shorts, UULV 라이브)을 따로 읽어서 칩 필터에 쓸 종류를 함께 안다.
// 합치면 UU(전체 업로드)와 같은 영상이고, 비용 차이는 채널당 많아야 2 unit 이다.
//
// 할당량 보호
//   - 하루(태평양 시간, 할당량 초기화 기준) 백필 예산 dailyUnits 를 넘지 않는다. 남은 분량은 다음 날 이어 받는다
//     (받은 자리 page_token 을 색인 파일에 둔다).
//   - 프로젝트 전체 사용량이 stopAtTotal 에 닿으면 백필을 멈춘다(사용자 요청 몫을 남긴다).
//   - 채널·종류마다 최근 channelCap 개까지만 받는다(영상이 수만 개인 뉴스 채널).
//   - 할당량 초과(QuotaError)를 받으면 그날은 더 부르지 않는다.
// 다시 받기: YouTube API 정책상 받은 데이터는 30일 넘게 둘 수 없으므로 refreshMs(기본 25일)마다 처음부터 다시 받는다.
// 다시 받는 회차가 끝나면 그 회차에 보이지 않은 영상(삭제·비공개로 바뀜·상한 밖으로 밀림)을 지운다.
// 25~30일 사이 다시 받기는 완료가 오래된 것부터 하고, 27일이 넘으면 새 채널보다 먼저 한다. 그래도 30일 안에 끝내지 못해
// 정리로 영상이 빠지면 그 소스의 '완료'를 풀어 '준비 중' 안내가 다시 뜨고 처음부터 다시 받는다(searchIndex.ts purge).
// node 내장 모듈과 searchIndex.ts 만 써서 `node --test` 로 시험한다.
import type { IndexInput, IndexKind, SearchIndex, SourceRow } from "./searchIndex.ts";

export type UploadsPage = { videos: IndexInput[]; nextPageToken?: string };
/** 재생목록 한 페이지(1 unit). 해당 종류 영상이 하나도 없는 채널의 재생목록은 404(notFound)다. */
export type FetchUploads = (channelId: string, kind: IndexKind, pageToken?: string) => Promise<UploadsPage>;

export type BackfillOptions = {
  /** 하루 백필 예산(unit) */
  dailyUnits: number;
  /** 프로젝트 전체 사용량이 이만큼이면 백필을 멈춘다 */
  stopAtTotal: number;
  /** 채널·종류마다 받는 최근 영상 수 상한 */
  channelCap: number;
  /** 이만큼 지나면 처음부터 다시 받는다 */
  refreshMs: number;
  /** 완료 뒤 이만큼 지나면(30일 정리가 가까움) 새 채널보다 먼저 다시 받는다. 없으면 refreshMs + 2일 */
  urgentMs?: number;
  /** 실패한 소스를 다시 시도할 때까지 쉬는 시간 */
  retryMs: number;
  /** 오늘(할당량 기준) 프로젝트 전체가 쓴 unit. 백필 호출도 포함된다 */
  totalUsedToday: () => number;
  /** 할당량 날짜(태평양 시간) */
  day: (now: number) => string;
  isNotFound: (e: unknown) => boolean;
  isQuota: (e: unknown) => boolean;
};

export type StepResult = "fetched" | "completed" | "idle" | "budget" | "quota" | "error";

type Budget = { day: string; units: number; quotaHit?: boolean };

export class Backfiller {
  private readonly index: SearchIndex;
  private readonly fetchUploads: FetchUploads;
  private readonly opt: BackfillOptions;

  constructor(index: SearchIndex, fetchUploads: FetchUploads, opt: BackfillOptions) {
    this.index = index;
    this.fetchUploads = fetchUploads;
    this.opt = opt;
  }

  budget(now: number): Budget {
    const day = this.opt.day(now);
    try {
      const b = JSON.parse(this.index.getMeta("budget") ?? "null") as Budget | null;
      if (b && b.day === day) return b;
    } catch {}
    return { day, units: 0 };
  }

  private spend(now: number, patch: Partial<Budget> = {}) {
    const b = this.budget(now);
    this.index.setMeta("budget", JSON.stringify({ ...b, units: b.units + 1, ...patch }));
  }

  /** 재생목록 한 페이지를 받는다. 예산이 없거나 받을 것이 없으면 아무것도 부르지 않는다. */
  async step(now: number): Promise<StepResult> {
    const b = this.budget(now);
    if (b.quotaHit) return "quota";
    if (b.units + 1 > this.opt.dailyUnits) return "budget";
    if (this.opt.totalUsedToday() + 1 > this.opt.stopAtTotal) return "quota";
    let s: SourceRow | null = this.index.nextSource(now, now - this.opt.refreshMs, now - (this.opt.urgentMs ?? this.opt.refreshMs + 2 * 86_400_000));
    if (!s) return "idle";
    if (s.cycleStartedAt === null) {
      this.index.startCycle(s, now);
      s = { ...s, cycleStartedAt: now, pageToken: null, fetched: 0 };
    }
    let page: UploadsPage;
    try {
      page = await this.fetchUploads(s.channelId, s.kind, s.pageToken ?? undefined);
    } catch (e) {
      if (this.opt.isQuota(e)) {
        this.spend(now, { quotaHit: true });
        return "quota";
      }
      this.spend(now);
      if (this.opt.isNotFound(e)) {
        // 이 종류 영상이 없는 채널: 빈 목록으로 끝낸다(남아 있던 영상도 지운다).
        this.index.savePage(s, [], undefined, true, now);
        return "completed";
      }
      this.index.deferSource(s, now + this.opt.retryMs);
      console.warn(`[backfill] ${s.channelId}/${s.kind} 실패, 나중에 다시: ${(e as Error).message}`);
      return "error";
    }
    this.spend(now);
    const done = !page.nextPageToken || s.fetched + page.videos.length >= this.opt.channelCap;
    this.index.savePage(s, page.videos, page.nextPageToken, done, now);
    return done ? "completed" : "fetched";
  }
}
