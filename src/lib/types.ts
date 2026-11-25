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
};

/** 피드 칩: 전체 / 동영상 / Shorts / 라이브 (게시물은 준비 중) */
export type FeedKind = "all" | "video" | "short" | "live";
