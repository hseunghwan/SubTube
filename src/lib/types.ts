export type Channel = {
  id: string;
  title: string;
  thumbnail: string;
  /** 구독하지 않고 채널 ID/URL/@handle 로 직접 추가한 채널 */
  extra?: boolean;
};

export type Video = {
  id: string;
  channelId: string;
  channelTitle: string;
  title: string;
  publishedAt: string;
  thumbnail: string;
  views?: number;
  /** 좋아요 수(영상 정보와 함께 받는다) */
  likes?: number;
  durationSec?: number;
  isShort: boolean;
  isLive?: boolean;
  /** 라이브 방송(지난 라이브 포함) */
  isLiveContent?: boolean;
  description?: string;
};

export type PlayMode = "embed" | "tab";

export type Settings = {
  hideShorts: boolean;
  playMode: PlayMode;
  /** 피드에서 무음 미리 재생. 없으면 기기 기본값(움직임 줄이기·데이터 절약이면 끔) */
  inlinePlayback?: boolean;
};

export type AuthStatus = {
  mode: "mock" | "live";
  loggedIn: boolean;
  email?: string;
  /** 상단바 아바타 이미지 URL */
  picture?: string;
  /** youtube.force-ssl 승인 여부(좋아요·저장·고정 댓글) */
  canWrite?: boolean;
  /** 켜져 있는 할당량 절약 옵션 */
  quotaOptions?: QuotaOption[];
};

/**
 * 화면 동작을 바꾸는 할당량 절약 옵션(SUBTUBE_QUOTA_OPTIONS, 쉼표 구분). 기본은 모두 꺼져 있다.
 * - pinned-on-tap: 고정 댓글을 자동으로 불러오지 않고 '고정 댓글 보기'를 누를 때만(재생마다 1 unit)
 * - local-rating: 좋아요 상태를 YouTube 에 묻지 않고 SubTube 에서 누른 것만 표시(재생마다 2 unit). 좋아요 수는 영상 정보 값
 * - lazy-membership: 저장 창을 열 때 재생목록마다 영상이 들어 있는지 묻지 않음(열 때마다 재생목록 수만큼 unit)
 */
export const QUOTA_OPTIONS = ["pinned-on-tap", "local-rating", "lazy-membership"] as const;
export type QuotaOption = (typeof QUOTA_OPTIONS)[number];

/** 피드 칩: 전체 / 동영상 / Shorts / 라이브 */
export type FeedKind = "all" | "video" | "short" | "live";
