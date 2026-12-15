"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { YT_STATE, type YTPlayer } from "@/lib/ytApi";
import {
  CaptionsIcon,
  CheckIcon,
  FullscreenExitIcon,
  FullscreenIcon,
  PauseIcon,
  PlayIcon,
  SeekArrowsIcon,
  SettingsIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from "./Icons";

/*
 * 시청 화면 플레이어 컨트롤. 플레이어는 controls=0 으로 띄우고, 컨트롤은 IFrame Player API 로 직접 그린다
 * (YouTube 앱 세로 화면 모양: 누르면 어둡게 깔리며 가운데 재생/일시정지, 오른쪽 위 음소거·자막·설정,
 * 왼쪽 아래 시간, 오른쪽 아래 전체 화면, 맨 아래 진행바; 재생 중 3초 뒤 사라짐; 두 번 탭하면 ±10초).
 *
 * YouTube API 정책: 플레이어를 자르거나 가리지 않는다. 우리 컨트롤은 사용자가 불렀을 때만 위에 뜨고,
 * 재생이 끝나면(YouTube 종료 화면: 다시보기·공유·로고) 우리 층을 아예 빼서 YouTube 화면을 그대로 누를 수 있게 둔다.
 * 화질은 API 로 바꿀 수 없으므로(setPlaybackQuality 는 아무 일도 하지 않음) 자동에 맡기고 메뉴에 넣지 않는다.
 */

const HIDE_MS = 3000;
const DOUBLE_TAP_MS = 300;
const SEEK_STEP = 10;

function fmt(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (x: number) => String(x).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

type Snap = { t: number; d: number; buf: number; muted: boolean; vol: number; hasCc: boolean; ccOn: boolean; rate: number };
const EMPTY: Snap = { t: 0, d: 0, buf: 0, muted: false, vol: 100, hasCc: false, ccOn: false, rate: 1 };

function read(p: YTPlayer, prev: Snap): Snap {
  try {
    const opts = p.getOptions?.() ?? [];
    const track = opts.includes("captions") ? (p.getOption("captions", "track") as { languageCode?: string } | undefined) : undefined;
    return {
      t: p.getCurrentTime() || 0,
      d: p.getDuration() || 0,
      buf: p.getVideoLoadedFraction() || 0,
      muted: p.isMuted(),
      vol: p.getVolume(),
      hasCc: opts.includes("captions"),
      ccOn: !!track?.languageCode,
      rate: p.getPlaybackRate() || 1,
    };
  } catch {
    return prev;
  }
}

export default function PlayerControls({
  player,
  state,
  fullscreenTarget,
}: {
  player: React.RefObject<YTPlayer | null>;
  state: number;
  fullscreenTarget: React.RefObject<HTMLElement | null>;
}) {
  const [shown, setShown] = useState(false);
  const [snap, setSnap] = useState<Snap>(EMPTY);
  const [scrub, setScrub] = useState<number | null>(null); // 끌고 있는 위치(0~1)
  const [menu, setMenu] = useState(false);
  const [ripple, setRipple] = useState<{ dir: -1 | 1; n: number } | null>(null);
  const [isFs, setIsFs] = useState(false);
  const [stalledState, setStalledState] = useState<number | null>(null); // 자동재생이 막혀 시작하지 못한 상태
  const [ccOverride, setCcOverride] = useState<boolean | null>(null); // 막 누른 자막 상태(플레이어 반영 전)
  const ccTimer = useRef(0);
  const hideTimer = useRef(0);
  const tapTimer = useRef(0);
  const lastTap = useRef<{ t: number; side: -1 | 0 | 1 } | null>(null);
  const rippleTimer = useRef(0);
  const seekRef = useRef<HTMLDivElement>(null);

  const playing = state === YT_STATE.PLAYING || state === YT_STATE.BUFFERING;
  const ended = state === YT_STATE.ENDED;
  const paused = state === YT_STATE.PAUSED;
  const fsEnabled = typeof document !== "undefined" && !!document.fullscreenEnabled;

  // 시작하지 못하고 멈춰 있으면(자동재생 차단) 2초 뒤 우리 층을 빼서 YouTube 의 재생 버튼을 그대로 누르게 한다.
  const notStarted = state === -1 || state === YT_STATE.CUED;
  useEffect(() => {
    if (!notStarted) return;
    const t = window.setTimeout(() => setStalledState(state), 2000);
    return () => window.clearTimeout(t);
  }, [notStarted, state]);
  const stalled = notStarted && stalledState === state;

  const visible = shown || paused || menu || scrub !== null;

  const poke = useCallback(() => {
    setShown(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setShown(false), HIDE_MS);
  }, []);

  // 재생 중이 아니면 자동으로 숨기지 않는다.
  useEffect(() => {
    if (!playing) window.clearTimeout(hideTimer.current);
    else if (shown && !menu && scrub === null) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(() => setShown(false), HIDE_MS);
    }
  }, [playing, shown, menu, scrub]);

  useEffect(
    () => () => {
      window.clearTimeout(hideTimer.current);
      window.clearTimeout(tapTimer.current);
      window.clearTimeout(rippleTimer.current);
      window.clearTimeout(ccTimer.current);
    },
    [],
  );

  // 진행 상태 읽기(보일 때 250ms, 숨었을 때 1초)
  useEffect(() => {
    const tick = () => {
      const p = player.current;
      if (p) setSnap((s) => read(p, s));
    };
    tick();
    const iv = window.setInterval(tick, visible ? 250 : 1000);
    return () => window.clearInterval(iv);
  }, [player, visible, state]);

  useEffect(() => {
    const onFs = () => setIsFs(!!document.fullscreenElement && document.fullscreenElement === fullscreenTarget.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, [fullscreenTarget]);

  const call = (fn: (p: YTPlayer) => void) => {
    const p = player.current;
    if (!p) return;
    try {
      fn(p);
      setSnap((s) => read(p, s));
    } catch {}
  };

  const togglePlay = () =>
    call((p) => {
      if (ended) {
        p.seekTo(0, true);
        p.playVideo();
      } else if (playing) p.pauseVideo();
      else p.playVideo();
    });

  const seekBy = (dt: number) =>
    call((p) => {
      const d = p.getDuration();
      p.seekTo(Math.min(Math.max(0, p.getCurrentTime() + dt), d > 0 ? d - 0.5 : Infinity), true);
    });

  const toggleMute = () => call((p) => (p.isMuted() ? p.unMute() : p.mute()));

  const ccOn = ccOverride ?? snap.ccOn;
  const toggleCc = () =>
    call((p) => {
      if (ccOn) p.unloadModule("captions");
      else p.loadModule("captions");
      setCcOverride(!ccOn);
      window.clearTimeout(ccTimer.current);
      ccTimer.current = window.setTimeout(() => setCcOverride(null), 2000);
    });

  const toggleFullscreen = async () => {
    const el = fullscreenTarget.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        try {
          screen.orientation?.unlock?.();
        } catch {}
      } else {
        await el.requestFullscreen({ navigationUI: "hide" });
        try {
          await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.("landscape");
        } catch {}
      }
    } catch {}
  };

  // 영상 위 빈 곳 누르기: 터치는 한 번 = 컨트롤 보이기/숨기기, 양옆 두 번 = ±10초. 마우스는 한 번 = 재생/일시정지.
  function onLayerPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return;
    if (menu) {
      setMenu(false);
      return;
    }
    if (e.pointerType === "mouse") {
      togglePlay();
      poke();
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const side: -1 | 0 | 1 = x < 0.4 ? -1 : x > 0.6 ? 1 : 0;
    const prev = lastTap.current;
    const now = e.timeStamp;
    if (prev && now - prev.t < DOUBLE_TAP_MS && side !== 0 && prev.side === side) {
      window.clearTimeout(tapTimer.current);
      lastTap.current = { t: now, side }; // 계속 두드리면 10초씩 더
      seekBy(side * SEEK_STEP);
      setRipple((rp) => ({ dir: side, n: rp && rp.dir === side ? rp.n + 1 : 1 }));
      window.clearTimeout(rippleTimer.current);
      rippleTimer.current = window.setTimeout(() => setRipple(null), 700);
      return;
    }
    lastTap.current = { t: now, side };
    window.clearTimeout(tapTimer.current);
    const wasVisible = visible;
    tapTimer.current = window.setTimeout(
      () => {
        if (wasVisible && !paused) {
          window.clearTimeout(hideTimer.current);
          setShown(false);
        } else poke();
      },
      side === 0 ? 0 : DOUBLE_TAP_MS,
    );
  }

  // 진행바 끌기
  const fracAt = (clientX: number) => {
    const r = seekRef.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width));
  };
  function onSeekDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!snap.d) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setScrub(fracAt(e.clientX));
    window.clearTimeout(hideTimer.current);
    setShown(true);
  }
  function onSeekMove(e: React.PointerEvent<HTMLDivElement>) {
    if (scrub === null) return;
    setScrub(fracAt(e.clientX));
  }
  function onSeekUp(e: React.PointerEvent<HTMLDivElement>) {
    if (scrub === null) return;
    const f = fracAt(e.clientX);
    setScrub(null);
    call((p) => p.seekTo(f * snap.d, true));
    setSnap((s) => ({ ...s, t: f * s.d }));
    poke();
  }

  // 데스크톱 단축키(YouTube 와 같은 키)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const k = e.key.toLowerCase();
      const act: Record<string, () => void> = {
        k: togglePlay,
        " ": togglePlay,
        j: () => seekBy(-SEEK_STEP),
        l: () => seekBy(SEEK_STEP),
        arrowleft: () => seekBy(-5),
        arrowright: () => seekBy(5),
        m: toggleMute,
        c: toggleCc,
        f: toggleFullscreen,
      };
      if (k === " " && t?.tagName === "BUTTON") return;
      const fn = act[k];
      if (!fn) return;
      e.preventDefault();
      fn();
      poke();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const t = scrub !== null ? scrub * snap.d : snap.t;
  const played = snap.d > 0 ? Math.min(1, t / snap.d) : 0;
  const rates = (() => {
    try {
      return player.current?.getAvailablePlaybackRates() ?? [];
    } catch {
      return [];
    }
  })();

  if (ended || stalled) return null; // YouTube 종료 화면·재생 버튼을 그대로 둔다

  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div
      className={`pc${visible ? " pc-on" : ""}`}
      onPointerUp={onLayerPointerUp}
      onPointerMove={(e) => e.pointerType === "mouse" && poke()}
      onDoubleClick={(e) => e.target === e.currentTarget && toggleFullscreen()}
    >
      {ripple && (
        <div className={`pc-ripple ${ripple.dir < 0 ? "pc-ripple-back" : "pc-ripple-fwd"}`} aria-hidden>
          <SeekArrowsIcon back={ripple.dir < 0} />
          <span>{ripple.n * SEEK_STEP}초</span>
        </div>
      )}

      <div className="pc-top" onPointerUp={stop}>
        <button type="button" className="pc-btn" onClick={toggleMute} aria-label={snap.muted ? "소리 켜기" : "음소거"} tabIndex={visible ? 0 : -1}>
          {snap.muted || snap.vol === 0 ? <VolumeOffIcon /> : <VolumeOnIcon />}
        </button>
        <input
          className="pc-volume"
          type="range"
          min={0}
          max={100}
          value={snap.muted ? 0 : snap.vol}
          aria-label="볼륨"
          tabIndex={visible ? 0 : -1}
          onChange={(e) =>
            call((p) => {
              const v = Number(e.target.value);
              p.setVolume(v);
              if (v > 0 && p.isMuted()) p.unMute();
            })
          }
        />
        {snap.hasCc && (
          <button
            type="button"
            className="pc-btn"
            onClick={toggleCc}
            aria-label={ccOn ? "자막 끄기" : "자막 켜기"}
            aria-pressed={ccOn}
            tabIndex={visible ? 0 : -1}
          >
            <CaptionsIcon on={ccOn} />
          </button>
        )}
        <button
          type="button"
          className="pc-btn"
          onClick={() => setMenu((m) => !m)}
          aria-label="설정"
          aria-expanded={menu}
          tabIndex={visible ? 0 : -1}
        >
          <SettingsIcon />
        </button>
      </div>

      <button
        type="button"
        className="pc-center"
        onPointerUp={stop}
        onClick={() => {
          togglePlay();
          if (!playing) poke();
        }}
        aria-label={playing ? "일시정지" : "재생"}
        tabIndex={visible ? 0 : -1}
      >
        {playing ? <PauseIcon size={36} /> : <PlayIcon size={36} />}
      </button>

      <div className="pc-bottom" onPointerUp={stop}>
        <span className="pc-time">
          {fmt(t)} <span className="pc-time-dur">/ {fmt(snap.d)}</span>
        </span>
        {snap.rate !== 1 && <span className="pc-rate">{snap.rate}x</span>}
        {fsEnabled && (
          <button
            type="button"
            className="pc-btn pc-fs"
            onClick={toggleFullscreen}
            aria-label={isFs ? "전체 화면 종료" : "전체 화면"}
            tabIndex={visible ? 0 : -1}
          >
            {isFs ? <FullscreenExitIcon /> : <FullscreenIcon />}
          </button>
        )}
      </div>

      <div
        ref={seekRef}
        className={`pc-seek${scrub !== null ? " pc-seeking" : ""}`}
        onPointerDown={onSeekDown}
        onPointerMove={onSeekMove}
        onPointerUp={onSeekUp}
        onPointerCancel={() => setScrub(null)}
        role="slider"
        aria-label="재생 위치"
        aria-valuemin={0}
        aria-valuemax={Math.round(snap.d)}
        aria-valuenow={Math.round(t)}
        aria-valuetext={`${fmt(t)} / ${fmt(snap.d)}`}
        tabIndex={visible ? 0 : -1}
      >
        <div className="pc-seek-track">
          <div className="pc-seek-buf" style={{ width: `${Math.min(100, snap.buf * 100)}%` }} />
          <div className="pc-seek-played" style={{ width: `${played * 100}%` }} />
        </div>
        <div className="pc-seek-dot" style={{ left: `${played * 100}%` }} />
      </div>

      {menu && <div className="pc-menu-catcher" onPointerUp={(e) => (e.stopPropagation(), setMenu(false))} />}
      {menu && (
        <div className="pc-menu" role="menu" aria-label="재생 속도" onPointerUp={stop}>
          <div className="pc-menu-title">재생 속도</div>
          {(rates.length ? rates : [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]).map((r) => (
            <button
              key={r}
              type="button"
              role="menuitemradio"
              aria-checked={snap.rate === r}
              className="pc-menu-item"
              onClick={() => {
                call((p) => p.setPlaybackRate(r));
                setMenu(false);
                poke();
              }}
            >
              <span className="pc-menu-check">{snap.rate === r && <CheckIcon size={20} />}</span>
              {r === 1 ? "보통" : `${r}x`}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
