export type Channel = {
  id: string;
  title: string;
  thumbnail: string;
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
