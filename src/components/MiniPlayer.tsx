"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { isAndroidApp, reportMedia, reportPlayback } from "@/lib/androidApp";
import { decideAxis, dragLook, shouldCollapse, SNAP_BACK_MS, VelocityTracker, type Axis } from "@/lib/collapseGesture";
import { t as tPlain, useT } from "@/lib/i18n";
import { trackVideoPlay } from "@/lib/track";
import { loadYouTubeApi, YT_STATE, type YTPlayer } from "@/lib/ytApi";
import { embedUrl, IFRAME_ALLOW } from "./EmbedFrame";
import { CloseIcon, ExpandIcon, PauseIcon, PlayIcon } from "./Icons";

/*
 * 시청 화면 플레이어와 미니 플레이어는 같은 iframe 하나다. iframe 은 레이아웃(루트) 아래 한 번만 만들고,
 * 시청 화면에서는 .player 자리(slot) 위에 겹쳐 두고, 다른 화면으로 가면 같은 요소를 미니 플레이어 자리로 옮긴다
 * (DOM 위치는 그대로 두고 CSS 만 바꾸므로 다시 로드되지 않는다).
 *
 * 값 출처(rea 로 youtube.com 2026-12 kevlar_base CSS 를 읽음, docs/design-notes.md):
 *   ytdMiniplayerComponentHost 400×225, right/bottom 16px, z 2030, 콘텐츠 반경 12px,
 *   그림자 0 2px 5px rgba(0,0,0,.16), 0 3px 6px rgba(0,0,0,.2), 정보 바 76px(패딩 12px 16px, 제목 14/20 500, 보조 12/18 + 위 4px),
 *   등장 fade-in-up(translateY 70px→0, .366s cubic-bezier(.05,0,0,1)), 끌어 놓기 snap .5s cubic-bezier(.05,0,0,1),
 *   플레이어 위 스크림 rgba(0,0,0,.5) .2s cubic-bezier(.4,0,.2,1) .1s, 펼치기·닫기 버튼 40×40(패딩 8).
 * 모바일 하단 바는 YouTube 앱 모양(16:9 썸네일 영상 + 제목/채널 + 재생·닫기)을 따른다.
 */

const EASE = "cubic-bezier(.05,0,0,1)";
const MOVE_MS = 366;
const SNAP_MS = 500;

type Session = { id: string; embedId: string; start?: number };
type Meta = { title: string; channelTitle?: string };

type Ctx = {
  /** 지금 플레이어에 올라 있는 영상(YouTube ID 기준, 목업은 id 와 embedId 가 다르다). */
  currentId: string | null;
  /** 실제로 재생 중인지(피드 미리 재생을 막는 데 쓴다). */
  playing: boolean;
  /** 미니 플레이어로 떠 있는지. */
  mini: boolean;
  open: (s: Session) => void;
  setMeta: (id: string, meta: Meta) => void;
  registerSlot: (el: HTMLElement | null) => void;
  /** 시청 화면을 접는다(앱 안 뒤로 버튼, 아래로 끌기). */
  collapse: () => void;
  /** 시청 화면을 끌어 내리는 중인 거리(px)와 손가락 x(영상이 그 점을 향해 줄어든다). null 이면 제자리로. */
  dragWatch: (dy: number | null, x?: number) => void;
};

const PlayerContext = createContext<Ctx | null>(null);

export function usePlayer(): Ctx {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("PlayerProvider 밖에서 usePlayer 호출");
  return ctx;
}

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * 앱 안에서 쌓은 히스토리 위치를 history.state 에 적어 둔다. 시청 화면을 접을 때 앱 안 이전 화면이 있으면
 * 뒤로 가고(브라우저·안드로이드 뒤로와 같은 동작), 바로 /watch 로 들어왔으면 피드로 바꿔 간다.
 */
let lastIdx = -1;
function stampHistory(): number {
  const st = (history.state ?? {}) as Record<string, unknown>;
  if (typeof st.subtubeIdx === "number") {
    lastIdx = st.subtubeIdx;
    return lastIdx;
  }
  lastIdx += 1;
  try {
    history.replaceState({ ...st, subtubeIdx: lastIdx }, "");
  } catch {}
  return lastIdx;
}

export default function PlayerProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [session, setSession] = useState<Session | null>(null);
  const [gen, setGen] = useState(0); // 새 세션(닫은 뒤 다시 열기)마다 iframe 을 새로 만든다
  const [meta, setMetaState] = useState<{ id: string; meta: Meta } | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const sessionRef = useRef<Session | null>(null);
  const hostApi = useRef<HostApi | null>(null);

  useEffect(() => {
    stampHistory();
  }, [pathname]);

  const open = useCallback((s: Session) => {
    stampHistory();
    const cur = sessionRef.current;
    if (cur && cur.id === s.id) return; // 같은 영상: 이어서 재생(펼치기)
    if (!cur) setGen((g) => g + 1);
    sessionRef.current = s;
    setSession(s);
  }, []);

  const close = useCallback(() => {
    sessionRef.current = null;
    setSession(null);
    setPlaying(false);
    setBuffering(false);
  }, []);

  const setMeta = useCallback((id: string, m: Meta) => setMetaState({ id, meta: m }), []);

  const collapse = useCallback(() => {
    if (stampHistory() > 0) router.back();
    else router.replace("/");
  }, [router]);

  const expand = useCallback(() => {
    const cur = sessionRef.current;
    if (cur) router.push(`/watch?v=${cur.id}`);
  }, [router]);

  const dragWatch = useCallback((dy: number | null, x?: number) => hostApi.current?.drag(dy, x), []);

  const full = !!session && !!slot && pathname === "/watch";
  const mini = !!session && !full;

  // 모바일 하단 바가 떠 있으면 스낵바·페이지 끝을 그만큼 올린다.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("has-mini", mini);
    return () => root.classList.remove("has-mini");
  }, [mini]);

  // 안드로이드 앱: 재생 상태를 알려 홈으로 나갈 때 PIP 로 이어 보게 하고, PIP 동안은 영상만 꽉 채운다(lib/androidApp.ts).
  useEffect(() => reportPlayback(!!session, !!session && playing, !!session && buffering), [session, playing, buffering]);
  useEffect(() => {
    if (!isAndroidApp()) return;
    const onPip = (e: Event) => document.documentElement.classList.toggle("pip", (e as CustomEvent<boolean>).detail === true);
    window.addEventListener("subtube:pip", onPip);
    return () => window.removeEventListener("subtube:pip", onPip);
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      currentId: session?.id ?? null,
      playing,
      mini,
      open,
      setMeta,
      registerSlot: setSlot,
      collapse,
      dragWatch,
    }),
    [session?.id, playing, mini, open, setMeta, collapse, dragWatch],
  );

  return (
    <PlayerContext.Provider value={value}>
      {children}
      {session && (
        <PlayerHost
          key={gen}
          session={session}
          meta={meta && meta.id === session.id ? meta.meta : null}
          slot={full ? slot : null}
          onPlaying={setPlaying}
          onBuffering={setBuffering}
          onExpand={expand}
          onCollapse={collapse}
          onClose={close}
          apiRef={hostApi}
        />
      )}
    </PlayerContext.Provider>
  );
}

type HostApi = { drag: (dy: number | null, x?: number) => void };

function PlayerHost({
  session,
  meta,
  slot,
  onPlaying,
  onBuffering,
  onExpand,
  onCollapse,
  onClose,
  apiRef,
}: {
  session: Session;
  meta: Meta | null;
  slot: HTMLElement | null;
  onPlaying: (p: boolean) => void;
  onBuffering: (b: boolean) => void;
  onExpand: () => void;
  onCollapse: () => void;
  onClose: () => void;
  apiRef: React.RefObject<HostApi | null>;
}) {
  const t = useT();
  const full = !!slot;
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const loadedId = useRef<string>(session.embedId);
  const lastRect = useRef<DOMRect | null>(null);
  const prevFull = useRef<boolean | null>(null);
  const [state, setState] = useState<number>(-1);
  const [progress, setProgress] = useState(0);
  const closing = useRef(false);
  const latest = useRef(session);

  const isPlaying = state === YT_STATE.PLAYING || state === YT_STATE.BUFFERING;
  useEffect(() => onPlaying(state === YT_STATE.PLAYING), [state, onPlaying]);
  useEffect(() => onBuffering(state === YT_STATE.BUFFERING), [state, onBuffering]);

  // GA video_play: 재생이 새로 시작될 때마다(새 영상, 일시정지·끝난 뒤 다시 재생). 버퍼링 뒤 이어지는 재생은 세지 않는다.
  const fullRef = useRef(full);
  useEffect(() => {
    fullRef.current = full;
  }, [full]);
  const settled = useRef<number>(-1);
  const onState = useCallback((s: number) => {
    setState(s);
    if (s === YT_STATE.BUFFERING) return;
    if (s === YT_STATE.PLAYING && settled.current !== YT_STATE.PLAYING) {
      const pip = document.documentElement.classList.contains("pip");
      trackVideoPlay(pip ? "pip" : fullRef.current ? "watch" : "mini_player");
    }
    settled.current = s;
  }, []);

  // iframe 은 이 컴포넌트가 사는 동안 하나만 만든다.
  useEffect(() => {
    const host = frameRef.current!;
    const iframe = document.createElement("iframe");
    iframe.src = embedUrl(session.embedId, session.start, { api: true });
    iframe.title = tPlain("player.title");
    iframe.allow = IFRAME_ALLOW;
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    host.appendChild(iframe);
    let dead = false;
    loadYouTubeApi().then((YT) => {
      if (dead) return;
      new YT.Player(iframe, {
        events: {
          onReady: (e) => {
            if (dead) return;
            player.current = e.target;
            // 준비 전에 다른 영상으로 바뀌었으면 지금 싣는다.
            const want = latest.current;
            if (want.embedId !== loadedId.current) {
              loadedId.current = want.embedId;
              e.target.loadVideoById({ videoId: want.embedId, startSeconds: want.start });
            }
          },
          onStateChange: (e) => !dead && onState(e.data),
        },
      });
    });
    return () => {
      dead = true;
      try {
        player.current?.stopVideo();
      } catch {}
      player.current = null;
      iframe.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 첫 영상으로 한 번만 만든다. 이후 영상은 아래 effect 가 바꾼다.
  }, []);

  // 미니 플레이어가 떠 있는 동안 다른 영상을 고르면 같은 플레이어에서 영상만 바꾼다.
  useEffect(() => {
    latest.current = session;
    if (session.embedId === loadedId.current) return;
    const p = player.current;
    if (!p) return; // onReady 에서 싣는다
    loadedId.current = session.embedId;
    settled.current = -1;
    setProgress(0);
    p.loadVideoById({ videoId: session.embedId, startSeconds: session.start });
  }, [session]);

  // 시청 화면에서는 slot 위에 겹쳐 둔다. 보통은 문서 좌표(스크롤과 함께 움직인다)이고, 좁은 화면처럼 slot 이
  // 화면 위에 붙어 있으면(position: sticky) 화면 좌표에 고정한다(YouTube 모바일 .sticky-player).
  const sticky = useRef(false);
  const place = useCallback(() => {
    const box = boxRef.current;
    if (!box) return;
    if (slot) {
      const r = slot.getBoundingClientRect();
      sticky.current = getComputedStyle(slot).position === "sticky";
      box.style.position = sticky.current ? "fixed" : "";
      box.style.top = `${r.top + (sticky.current ? 0 : window.scrollY)}px`;
      box.style.left = `${r.left + (sticky.current ? 0 : window.scrollX)}px`;
      box.style.width = `${r.width}px`;
      box.style.height = `${r.height}px`;
    } else {
      sticky.current = false;
      box.style.position = box.style.top = box.style.left = box.style.width = box.style.height = "";
    }
  }, [slot]);

  const remember = useCallback(() => {
    if (videoRef.current) lastRect.current = videoRef.current.getBoundingClientRect();
  }, []);

  // 펼침 ↔ 미니 전환: 자리를 옮긴 뒤 이전 위치에서 새 위치로 영상을 옮겨 보이게 한다(FLIP).
  useLayoutEffect(() => {
    const box = boxRef.current;
    const video = videoRef.current;
    if (!box || !video) return;
    box.style.transform = "";
    box.style.opacity = "";
    box.style.transition = "";
    place();
    const from = lastRect.current;
    const changed = prevFull.current !== null && prevFull.current !== full;
    prevFull.current = full;
    if (changed && from && !reducedMotion()) {
      const to = video.getBoundingClientRect();
      if (to.width > 0 && from.width > 0) {
        video.animate(
          [
            {
              transformOrigin: "0 0",
              transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`,
            },
            { transformOrigin: "0 0", transform: "none" },
          ],
          { duration: MOVE_MS, easing: EASE },
        );
      }
    }
    remember();
  }, [full, place, remember]);

  useEffect(() => {
    if (!slot) return;
    const ro = new ResizeObserver(() => {
      place();
      remember();
    });
    ro.observe(slot);
    ro.observe(document.body);
    const onScroll = () => {
      if (sticky.current) place();
      remember();
    };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll);
    };
  }, [slot, place, remember]);

  // 시청 화면을 끌어 내리는 동안 영상은 손가락을 따라 내려가며 줄어들고(손가락 x 쪽으로), 아래 내용은 흐려진다.
  const drag = useCallback(
    (dy: number | null, x?: number) => {
      const box = boxRef.current;
      if (!box) return;
      const content = slot?.closest<HTMLElement>(".watch") ?? null;
      if (dy === null) {
        const tr = `transform ${SNAP_BACK_MS}ms ${EASE}`;
        box.style.transition = tr;
        box.style.transform = "";
        if (content) {
          content.style.transition = `${tr}, opacity ${SNAP_BACK_MS}ms ${EASE}`;
          content.style.transform = content.style.opacity = "";
        }
        return;
      }
      const { scale, contentOpacity } = dragLook(dy, window.innerHeight);
      const r = slot?.getBoundingClientRect();
      const ox = x !== undefined && r ? Math.min(r.width, Math.max(0, x - r.left)) : 0;
      box.style.transition = "";
      box.style.transformOrigin = `${ox}px 0`;
      box.style.transform = `translateY(${dy}px) scale(${scale})`;
      if (content) {
        content.style.transition = "";
        content.style.transform = `translateY(${dy}px)`;
        content.style.opacity = String(contentOpacity);
      }
      remember();
    },
    [slot, remember],
  );
  useEffect(() => {
    apiRef.current = { drag };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef, drag]);

  // 좁은 화면 터치: 재생 중인 영상 위에서 아래로 끌면 접는다. iframe 은 다른 출처라 그 위의 터치를 페이지가 받을 수
  // 없으므로, 재생 중에만 투명한 판을 덮어 손짓을 받는다. 판을 누르면(끌지 않으면) 일시정지하고, 멈춘 동안은 판을
  // 치워 YouTube 플레이어 컨트롤(탐색·전체 화면·설정)을 그대로 쓴다.
  const pad = useRef<{ x: number; y: number; axis: Axis; v: VelocityTracker } | null>(null);
  function onPadStart(e: React.TouchEvent) {
    if (e.touches.length !== 1) {
      pad.current = null;
      return;
    }
    const p = e.touches[0];
    pad.current = { x: p.clientX, y: p.clientY, axis: null, v: new VelocityTracker() };
    pad.current.v.add(p.clientY, e.timeStamp);
  }
  function onPadMove(e: React.TouchEvent) {
    const g = pad.current;
    if (!g) return;
    const p = e.touches[0];
    const dy = p.clientY - g.y;
    g.axis ??= decideAxis(p.clientX - g.x, dy);
    if (g.axis !== "down") return;
    g.v.add(p.clientY, e.timeStamp);
    drag(Math.max(0, dy), p.clientX);
  }
  function onPadEnd(e: React.TouchEvent) {
    const g = pad.current;
    pad.current = null;
    if (!g) return;
    if (g.axis === null) {
      if (e.type === "touchend") {
        e.preventDefault(); // 뒤따르는 click 이 다른 곳에 가지 않게
        togglePlay();
      }
      return;
    }
    if (g.axis !== "down") return;
    const dy = Math.max(0, (e.changedTouches[0]?.clientY ?? g.y) - g.y);
    if (e.type === "touchend" && shouldCollapse(dy, window.innerHeight, g.v.velocity())) onCollapse();
    else drag(null);
  }

  // 안드로이드 앱: 재생 알림·잠금 화면에 제목·채널·썸네일·진행 위치를 보인다. 위치는 재생 상태가 바뀔 때(재생·멈춤·탐색 뒤
  // 버퍼링)마다 보내고, 그 사이는 앱이 재생 속도로 이어 센다.
  useEffect(() => {
    if (!isAndroidApp()) return;
    let duration = 0;
    let position = 0;
    try {
      duration = player.current?.getDuration() ?? 0;
      position = player.current?.getCurrentTime() ?? 0;
    } catch {}
    reportMedia({ id: session.embedId, title: meta?.title ?? "", artist: meta?.channelTitle ?? "", duration, position });
  }, [session.embedId, meta, state]);

  // 안드로이드 앱 PIP 창·재생 알림·잠금 화면의 재생/일시정지/탐색
  useEffect(() => {
    if (!isAndroidApp()) return;
    const onCmd = (e: Event) => {
      const p = player.current;
      const cmd = (e as CustomEvent<string>).detail;
      try {
        if (cmd === "play") p?.playVideo();
        else if (cmd === "pause") p?.pauseVideo();
        else if (cmd.startsWith("seek:")) p?.seekTo(Number(cmd.slice(5)), true);
      } catch {}
    };
    window.addEventListener("subtube:cmd", onCmd);
    return () => window.removeEventListener("subtube:cmd", onCmd);
  }, []);

  // 미니 플레이어 진행 막대
  useEffect(() => {
    if (full || !isPlaying) return;
    const iv = window.setInterval(() => {
      const p = player.current;
      if (!p) return;
      try {
        const d = p.getDuration();
        setProgress(d > 0 ? p.getCurrentTime() / d : 0);
      } catch {}
    }, 500);
    return () => window.clearInterval(iv);
  }, [full, isPlaying]);

  function togglePlay() {
    const p = player.current;
    if (!p) return;
    if (isPlaying) p.pauseVideo();
    else p.playVideo();
  }

  const dismiss = useCallback(
    (dir: 0 | 1 | -1) => {
      if (closing.current) return;
      closing.current = true;
      try {
        player.current?.pauseVideo();
      } catch {}
      const box = boxRef.current;
      if (!box || reducedMotion()) return onClose();
      const w = box.getBoundingClientRect().width;
      const cur = getComputedStyle(box).transform;
      const end = dir === 0 ? "translateY(70px)" : `translateX(${dir * w}px)`;
      box.style.transition = "";
      const a = box.animate([{ transform: cur === "none" ? "none" : cur, opacity: box.style.opacity || 1 }, { transform: end, opacity: 0 }], {
        duration: MOVE_MS,
        easing: EASE,
        fill: "forwards",
      });
      a.onfinish = () => onClose();
    },
    [onClose],
  );

  // 미니 플레이어 제스처: 누르면 펼치기, 위로 끌면 펼치기, 옆으로 밀면 닫기.
  const gesture = useRef<{ x: number; y: number; t: number; axis: "x" | "y" | null; id: number } | null>(null);
  function onPointerDown(e: React.PointerEvent) {
    if (full || e.button !== 0 || (e.target as Element).closest("button")) return;
    gesture.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, axis: null, id: e.pointerId };
  }
  function onPointerMove(e: React.PointerEvent) {
    const g = gesture.current;
    const box = boxRef.current;
    if (!g || !box || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.axis) {
      if (Math.hypot(dx, dy) < 8) return;
      g.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      box.setPointerCapture(e.pointerId);
    }
    box.style.transition = "";
    if (g.axis === "x") {
      const w = box.getBoundingClientRect().width;
      box.style.transform = `translateX(${dx}px)`;
      box.style.opacity = String(Math.max(0.2, 1 - Math.abs(dx) / w));
    } else {
      box.style.transform = `translateY(${Math.min(0, dy)}px)`;
      remember();
    }
  }
  function onPointerUp(e: React.PointerEvent) {
    const g = gesture.current;
    gesture.current = null;
    const box = boxRef.current;
    if (!g || !box || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    const v = (g.axis === "x" ? dx : dy) / Math.max(1, e.timeStamp - g.t); // px/ms
    if (!g.axis) return onExpand();
    if (g.axis === "x") {
      const w = box.getBoundingClientRect().width;
      if (Math.abs(dx) > w * 0.4 || Math.abs(v) > 0.5) return dismiss(dx > 0 ? 1 : -1);
    } else if (dy < -40 || v < -0.3) {
      return onExpand();
    }
    box.style.transition = `transform ${SNAP_MS}ms ${EASE}, opacity ${SNAP_MS}ms ${EASE}`;
    box.style.transform = "";
    box.style.opacity = "";
  }
  function onPointerCancel() {
    gesture.current = null;
    const box = boxRef.current;
    if (!box) return;
    box.style.transition = `transform ${SNAP_MS}ms ${EASE}, opacity ${SNAP_MS}ms ${EASE}`;
    box.style.transform = "";
    box.style.opacity = "";
  }

  const title = meta?.title ?? "";
  return (
    <div
      ref={boxRef}
      className={`mp ${full ? "mp-full" : "mp-mini"}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      role={full ? undefined : "region"}
      aria-label={full ? undefined : t("player.mini")}
    >
      <div className="mp-video" ref={videoRef}>
        <div className="mp-frame" ref={frameRef} />
        {full && isPlaying && (
          <div className="mp-drag" aria-hidden onTouchStart={onPadStart} onTouchMove={onPadMove} onTouchEnd={onPadEnd} onTouchCancel={onPadEnd} />
        )}
        {!full && (
          <div className="mp-scrim">
            <button type="button" className="mp-btn mp-expand" onClick={onExpand} aria-label={t("player.expand")} title={t("player.expand")}>
              <ExpandIcon />
            </button>
            <button type="button" className="mp-btn mp-close" onClick={() => dismiss(0)} aria-label={t("player.close")} title={t("player.close")}>
              <CloseIcon />
            </button>
            <button
              type="button"
              className="mp-btn mp-play"
              onClick={togglePlay}
              aria-label={isPlaying ? t("player.pause") : t("player.play")}
              title={isPlaying ? t("player.pause") : t("player.play")}
            >
              {isPlaying ? <PauseIcon size={36} /> : <PlayIcon size={36} />}
            </button>
          </div>
        )}
      </div>
      {!full && (
        <>
          <div className="mp-info">
            <div className="mp-title">{title}</div>
            {meta?.channelTitle && <div className="mp-sub">{meta.channelTitle}</div>}
          </div>
          <div className="mp-actions">
            <button type="button" className="icon-btn" onClick={togglePlay} aria-label={isPlaying ? t("player.pause") : t("player.play")}>
              {isPlaying ? <PauseIcon /> : <PlayIcon />}
            </button>
            <button type="button" className="icon-btn" onClick={() => dismiss(0)} aria-label={t("player.close")}>
              <CloseIcon />
            </button>
          </div>
          <div className="mp-progress" aria-hidden>
            <div className="mp-progress-played" style={{ width: `${Math.min(100, progress * 100)}%` }} />
          </div>
        </>
      )}
    </div>
  );
}

/** 좁은 화면 시청 화면: 맨 위에서 영상 아래 내용을 아래로 끌어도 접힌다. 모양은 PlayerHost 의 drag 가 맡는다. */
export function usePullToCollapse(ref: React.RefObject<HTMLElement | null>) {
  const { collapse, dragWatch } = usePlayer();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let g: { x: number; y: number; axis: Axis; v: VelocityTracker } | null = null;
    let dy = 0;
    const start = (e: TouchEvent) => {
      const inSheet = e.target instanceof Element && e.target.closest('[role="dialog"]');
      g = window.scrollY <= 0 && e.touches.length === 1 && !inSheet ? { x: e.touches[0].clientX, y: e.touches[0].clientY, axis: null, v: new VelocityTracker() } : null;
      dy = 0;
    };
    const move = (e: TouchEvent) => {
      if (!g) return;
      const p = e.touches[0];
      const d = p.clientY - g.y;
      g.axis ??= decideAxis(p.clientX - g.x, d);
      if (g.axis === null) return;
      if (g.axis !== "down") {
        g = null;
        return;
      }
      e.preventDefault();
      g.v.add(p.clientY, e.timeStamp);
      dy = Math.max(0, d);
      dragWatch(dy, p.clientX);
    };
    const end = (e: TouchEvent) => {
      if (g?.axis !== "down") {
        g = null;
        return;
      }
      const v = g.v.velocity();
      g = null;
      if (e.type === "touchend" && shouldCollapse(dy, window.innerHeight, v)) collapse();
      else dragWatch(null);
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [ref, collapse, dragWatch]);
}
