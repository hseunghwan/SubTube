// YouTube IFrame Player API 로더와 이 앱이 쓰는 만큼의 타입. 피드 미리 재생과 시청/미니 플레이어가 같이 쓴다.

export type YTPlayer = {
  loadVideoById(id: string | { videoId: string; startSeconds?: number }): void;
  stopVideo(): void;
  pauseVideo(): void;
  playVideo(): void;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  destroy(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getVolume(): number;
  setVolume(volume: number): void;
  getPlaybackRate(): number;
  setPlaybackRate(rate: number): void;
  getAvailablePlaybackRates(): number[];
  /** 0~1, 버퍼링된 비율(진행바의 회색 부분) */
  getVideoLoadedFraction(): number;
  /** 자막 모듈: loadModule("captions") 로 켜고 unloadModule("captions") 로 끈다. */
  loadModule(name: string): void;
  unloadModule(name: string): void;
  getOptions(): string[];
  getOption(module: string, option: string): unknown;
  setOption(module: string, option: string, value: unknown): void;
};

type PlayerEvents = {
  onReady?: (e: { target: YTPlayer }) => void;
  onStateChange?: (e: { data: number; target: YTPlayer }) => void;
  onError?: (e: { data: number }) => void;
};

export type YTNamespace = {
  Player: new (
    el: HTMLElement | string,
    opts: {
      videoId?: string;
      width?: string;
      height?: string;
      host?: string;
      playerVars?: Record<string, string | number>;
      events: PlayerEvents;
    },
  ) => YTPlayer;
};

/** 플레이어 상태 값(YT.PlayerState). */
export const YT_STATE = { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 } as const;

let apiPromise: Promise<YTNamespace> | null = null;

export function loadYouTubeApi(): Promise<YTNamespace> {
  const w = window as unknown as { YT?: YTNamespace & { loaded?: number }; onYouTubeIframeAPIReady?: () => void };
  if (w.YT?.Player) return Promise.resolve(w.YT);
  apiPromise ??= new Promise((resolve) => {
    const prev = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(w.YT!);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    document.head.appendChild(s);
  });
  return apiPromise;
}
