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
  description?: string;
};

export type PlayMode = "embed" | "tab";

export type Settings = {
  hideShorts: boolean;
  playMode: PlayMode;
};

export type AuthStatus = {
  mode: "mock" | "live";
  loggedIn: boolean;
  email?: string;
};
