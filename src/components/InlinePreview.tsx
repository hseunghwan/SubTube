"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatDuration } from "@/lib/format";
import { getLocale, useT } from "@/lib/i18n";
import { trackVideoPlay } from "@/lib/track";
import type { Video } from "@/lib/types";
import { loadYouTubeApi as loadApi, type YTPlayer } from "@/lib/ytApi";
import { CaptionsIcon, VolumeOffIcon, VolumeOnIcon } from "./Icons";

/*
 * 피드 미리 재생. 값과 규칙은 YouTube 번들 소스를 따른다.
 *
 * 데스크톱(마우스, www.youtube.com kevlar_base · oC7/XXe/F0y/wl4/X5a):
 *   카드 mouseenter → web_imp_hover_delay_ms(100) 뒤 → 썸네일이 가려지지 않았는지(X5a) 확인 →
 *   web_imp_open_delay_ms(50) 뒤 썸네일 left 가 5px 넘게 움직이지 않았으면 연다(wl4).
 *   mouseleave(미리보기 영역으로 옮겨 간 경우 제외), 썸네일 mousedown 이면 끝낸다.
 * 터치(m.youtube.com ytmweb DWELL_DETECTOR):
 *   IntersectionObserver {rootMargin:"-48px 0px -49px", threshold:.8} 로 80% 이상 보이는 카드 중
 *   가장 위(top 최소) 카드를 고르고, 바뀌면 이전 재생을 끝낸 뒤 mweb_dwell_delay_ms(500) 머물면 재생한다.
 *   (상단 여백은 이 앱의 상단바+칩 바 높이를 쓴다.)
 * 플레이어는 페이지에 하나(.video-preview 재사용)만 두고, 재생이 시작되면 바로 보인다(전환 없음).
 *
 * 컨트롤은 YouTube 앱 피드 자동재생처럼 오른쪽 위 음소거·자막 두 개만 둔다. 자막은 소리 없이 재생하는 동안
 * 기본으로 켠다(cc_load_policy=1). YouTube 플레이어 자체 UI 는 매개변수(controls=0 등)로만 줄이고,
 * 정책상 덮거나 잘라 내 가리지 않는다. 그래서 재생 시작 후 몇 초 동안은 YouTube 가 띄우는 제목·로고 등이 보인다.
 */

const HOVER_DELAY_MS = 100;
const OPEN_DELAY_MS = 50;
const STABILITY_PX = 5;
const DWELL_MS = 500;
const TOUCH_THRESHOLD = 0.8;
const START_TIMEOUT_MS = 5000; // 자동재생이 막힌 기기(iOS 저전력 모드 등)에서 포기하는 시간
// 자막 언어 우선순위: 화면 언어, 그다음 영어(없으면 YouTube 기본 트랙)
const ccLangs = () => [...new Set([getLocale().split("-")[0], "en"])];

type Box = { top: number; left: number; width: number; height: number };

export default function InlinePreview({
  gridRef,
  videos,
  enabled,
  openInTab,
}: {
  gridRef: React.RefObject<HTMLDivElement | null>;
  videos: Video[];
  enabled: boolean;
  openInTab: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const hostRef = useRef<HTMLDivElement>(null); // YT.Player 가 iframe 으로 바꿔 끼우는 자리
  const overlayRef = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const playerReady = useRef<Promise<YTPlayer> | null>(null);
  const activeId = useRef<string | null>(null);
  const reportedId = useRef<string | null>(null); // GA video_play 를 이미 보낸 미리 재생
  const failed = useRef(new Set<string>());
  const timers = useRef<number[]>([]);
  const startTimer = useRef(0);
  const byId = useRef(new Map<string, Video>());
  const [active, setActive] = useState<{ id: string; box: Box } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [captions, setCaptions] = useState<{ has: boolean; on: boolean }>({ has: false, on: true });
  const captionsOn = useRef(true);
  const [progress, setProgress] = useState({ t: 0, d: 0 });

  useEffect(() => {
    byId.current = new Map(videos.map((v) => [v.id, v]));
  }, [videos]);

  const clearTimers = () => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  };

  const boxOf = useCallback(
    (item: Element): Box | null => {
      const grid = gridRef.current;
      const thumb = item.querySelector(".thumb");
      if (!grid || !thumb) return null;
      const g = grid.getBoundingClientRect();
      const r = thumb.getBoundingClientRect();
      return { top: r.top - g.top, left: r.left - g.left, width: r.width, height: r.height };
    },
    [gridRef],
  );

  const stop = useCallback(() => {
    clearTimers();
    window.clearTimeout(startTimer.current);
    activeId.current = null;
    reportedId.current = null;
    setActive(null);
    setPlaying(false);
    setProgress({ t: 0, d: 0 });
    try {
      player.current?.stopVideo();
    } catch {}
  }, []);

  // 영상마다 자막 트랙이 있는지 보고, 필요하면 언어를 보정한다. 꺼 둔 상태면 다시 끈다(loadVideoById 가 되살린다).
  const syncCaptions = useCallback((p: YTPlayer) => {
    let has = false;
    try {
      has = p.getOptions().includes("captions");
      if (has && !captionsOn.current) p.unloadModule("captions");
      else if (has) pickCaptionTrack(p);
    } catch {}
    setCaptions({ has, on: captionsOn.current });
  }, []);

  const ensurePlayer = useCallback(
    (firstId: string): Promise<YTPlayer> => {
      playerReady.current ??= loadApi().then(
        (YT) =>
          new Promise<YTPlayer>((resolve) => {
            const p = new YT.Player(hostRef.current!, {
              videoId: firstId,
              width: "100%",
              height: "100%",
              playerVars: {
                autoplay: 1,
                mute: 1,
                controls: 0,
                playsinline: 1,
                rel: 0,
                disablekb: 1,
                fs: 0,
                iv_load_policy: 3,
                modestbranding: 1,
                cc_load_policy: 1,
                cc_lang_pref: ccLangs()[0],
                origin: location.origin,
              },
              events: {
                onReady: (e) => {
                  e.target.mute();
                  resolve(e.target);
                },
                onStateChange: (e) => {
                  if (e.data === 1) {
                    window.clearTimeout(startTimer.current);
                    if (activeId.current) {
                      if (reportedId.current !== activeId.current) {
                        reportedId.current = activeId.current;
                        trackVideoPlay("feed_autoplay");
                      }
                      setPlaying(true);
                      syncCaptions(e.target);
                    }
                  } else if (e.data === 0) {
                    // 끝까지 보면 썸네일로 돌아간다(m.youtube.com 은 끝나면 정지).
                    setPlaying(false);
                  }
                },
                onError: () => {
                  if (activeId.current) failed.current.add(activeId.current);
                  setPlaying(false);
                },
              },
            });
            player.current = p;
          }),
      );
      return playerReady.current;
    },
    [syncCaptions],
  );

  const start = useCallback(
    (item: Element) => {
      const id = item.getAttribute("data-vid");
      if (!id || failed.current.has(id) || activeId.current === id) return;
      const box = boxOf(item);
      if (!box) return;
      activeId.current = id;
      setPlaying(false);
      setMuted(true);
      captionsOn.current = true;
      setCaptions({ has: false, on: true });
      setProgress({ t: 0, d: byId.current.get(id)?.durationSec ?? 0 });
      setActive({ id, box });
      const first = !player.current;
      ensurePlayer(id).then((p) => {
        if (activeId.current !== id) return;
        p.mute();
        if (!first) p.loadVideoById(id);
        else p.playVideo();
      });
      window.clearTimeout(startTimer.current);
      startTimer.current = window.setTimeout(() => {
        if (activeId.current === id) {
          failed.current.add(id);
          stop();
        }
      }, START_TIMEOUT_MS);
    },
    [boxOf, ensurePlayer, stop],
  );

  // 재생 중 진행 표시(YouTube 인라인 컨트롤: 남은 시간 = 길이 - 재생 시간, 3px 진행바)
  useEffect(() => {
    if (!playing) return;
    const iv = window.setInterval(() => {
      const p = player.current;
      if (!p) return;
      try {
        setProgress({ t: p.getCurrentTime(), d: p.getDuration() });
      } catch {}
    }, 250);
    return () => window.clearInterval(iv);
  }, [playing]);

  // 창 크기·레이아웃이 바뀌면 위치를 다시 잡는다.
  useEffect(() => {
    if (!active) return;
    const grid = gridRef.current;
    if (!grid) return;
    const ro = new ResizeObserver(() => {
      const item = grid.querySelector(`.rich-item[data-vid="${CSS.escape(active.id)}"]`);
      const box = item && boxOf(item);
      if (!box) return stop();
      setActive((a) => (a && a.id === active.id ? { ...a, box } : a));
    });
    ro.observe(grid);
    return () => ro.disconnect();
  }, [active, boxOf, gridRef, stop]);

  // 화면을 떠나면 멈춘다.
  useEffect(() => {
    const onVis = () => document.hidden && stop();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [stop]);

  // 피드를 떠나면 플레이어를 정리한다(iframe 하나만 유지, 떠날 때 제거). 끄면 아래 hover/터치 effect 정리에서 멈춘다.
  useEffect(
    () => () => {
      clearTimers();
      window.clearTimeout(startTimer.current);
      try {
        player.current?.destroy();
      } catch {}
      player.current = null;
      playerReady.current = null;
    },
    [],
  );

  // 데스크톱: hover
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || !enabled || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let hovered: Element | null = null;

    const obscured = (item: Element) => {
      // YouTube X5a: 썸네일이 화면 밖으로 걸치거나 다른 요소(상단바 등)에 가려 있으면 열지 않는다.
      const thumb = item.querySelector(".thumb");
      if (!thumb) return true;
      const r = thumb.getBoundingClientRect();
      if (r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth) return true;
      const pts: [number, number][] = [
        [r.left + 6, r.top + 6],
        [r.right - 6, r.top + 6],
        [r.left + 6, r.bottom - 6],
        [r.right - 6, r.bottom - 6],
        [r.left + r.width / 2, r.top + r.height / 2],
      ];
      return pts.some(([x, y]) => {
        const el = document.elementFromPoint(x, y);
        return !el || !(item.contains(el) || overlayRef.current?.contains(el));
      });
    };

    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const item = (e.target as Element).closest(".rich-item[data-vid]");
      if (!item || item === hovered) return;
      hovered = item;
      clearTimers();
      if (activeId.current && activeId.current !== item.getAttribute("data-vid")) stop();
      timers.current.push(
        window.setTimeout(() => {
          if (hovered !== item || obscured(item)) return;
          const left = item.querySelector(".thumb")!.getBoundingClientRect().left;
          timers.current.push(
            window.setTimeout(() => {
              const now = item.querySelector(".thumb")?.getBoundingClientRect().left ?? NaN;
              if (hovered === item && Math.abs(now - left) <= STABILITY_PX) start(item);
            }, OPEN_DELAY_MS),
          );
        }, HOVER_DELAY_MS),
      );
    };
    const leaving = (to: EventTarget | null) => {
      const el = to instanceof Element ? to : null;
      if (el && (overlayRef.current?.contains(el) || (hovered && hovered.contains(el)))) return;
      hovered = null;
      stop();
    };
    const onOut = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const item = (e.target as Element).closest(".rich-item[data-vid]");
      if (item && item === hovered && !item.contains(e.relatedTarget as Node)) leaving(e.relatedTarget);
    };
    const onOverlayOut = (e: PointerEvent) => {
      if (e.pointerType === "mouse") leaving(e.relatedTarget);
    };
    const overlay = overlayRef.current;
    grid.addEventListener("pointerover", onOver);
    grid.addEventListener("pointerout", onOut);
    overlay?.addEventListener("pointerleave", onOverlayOut);
    return () => {
      grid.removeEventListener("pointerover", onOver);
      grid.removeEventListener("pointerout", onOut);
      overlay?.removeEventListener("pointerleave", onOverlayOut);
      stop();
    };
  }, [enabled, gridRef, start, stop]);

  // 터치: 스크롤을 멈추고 머문 카드
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || !enabled || matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const topInset = Math.round(document.querySelector(".chip-bar")?.getBoundingClientRect().bottom ?? 56);
    const visible = new Set<Element>();
    let current: Element | null = null;
    const pick = () => {
      let best: Element | null = null;
      let bestTop = Number.MAX_SAFE_INTEGER;
      for (const el of visible) {
        const top = el.getBoundingClientRect().top;
        if (!best || top < bestTop) {
          best = el;
          bestTop = top;
        }
      }
      if (best === current) return;
      current = best;
      clearTimers();
      stop();
      const item = best?.closest(".rich-item[data-vid]");
      if (item) timers.current.push(window.setTimeout(() => current === best && start(item), DWELL_MS));
    };
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (en.isIntersecting) visible.add(en.target);
          else visible.delete(en.target);
        }
        pick();
      },
      { rootMargin: `-${topInset}px 0px 0px`, threshold: TOUCH_THRESHOLD },
    );
    const observeAll = () => grid.querySelectorAll(".rich-item[data-vid] .thumb").forEach((t) => io.observe(t));
    observeAll();
    const mo = new MutationObserver(observeAll);
    mo.observe(grid, { childList: true });
    return () => {
      io.disconnect();
      mo.disconnect();
      stop();
    };
  }, [enabled, gridRef, start, stop]);

  const video = active ? videos.find((v) => v.id === active.id) : undefined;
  const remaining = Math.max(0, (progress.d || video?.durationSec || 0) - progress.t);

  function openWatch() {
    if (!active) return;
    const t = Math.floor(progress.t);
    if (openInTab) {
      window.open(`https://www.youtube.com/watch?v=${active.id}${t > 0 ? `&t=${t}s` : ""}`, "_blank", "noopener");
      return;
    }
    stop();
    router.push(`/watch?v=${active.id}${t > 0 ? `&t=${t}` : ""}`);
  }

  return (
    <div
      ref={overlayRef}
      className={`inline-preview${active ? "" : " idle"}${playing ? " playing" : ""}`}
      style={active ? { top: active.box.top, left: active.box.left, width: active.box.width, height: active.box.height } : undefined}
      data-ytd-video-preview-hit-box
      onClick={openWatch}
      aria-hidden={!playing}
    >
      <div className="inline-player">
        <div ref={hostRef} />
      </div>
      {playing && (
        <>
          <button
            type="button"
            className="inline-ctrl inline-mute"
            aria-label={muted ? t("preview.unmute") : t("preview.mute")}
            onClick={(e) => {
              e.stopPropagation();
              const p = player.current;
              if (!p) return;
              if (muted) p.unMute();
              else p.mute();
              setMuted(!muted);
            }}
          >
            {muted ? <VolumeOffIcon /> : <VolumeOnIcon />}
          </button>
          {captions.has && (
            <button
              type="button"
              className="inline-ctrl inline-cc"
              aria-label={captions.on ? t("preview.captionsOff") : t("preview.captionsOn")}
              aria-pressed={captions.on}
              onClick={(e) => {
                e.stopPropagation();
                const p = player.current;
                if (!p) return;
                try {
                  if (captions.on) p.unloadModule("captions");
                  else {
                    p.loadModule("captions");
                    pickCaptionTrack(p);
                  }
                } catch {}
                captionsOn.current = !captions.on;
                setCaptions({ ...captions, on: !captions.on });
              }}
            >
              <CaptionsIcon on={captions.on} />
            </button>
          )}
          {video?.isLive ? (
            <span className="badge badge-live inline-time">{t("badge.live")}</span>
          ) : (
            <span className="badge inline-time">{formatDuration(Math.round(remaining)) ?? ""}</span>
          )}
          {!video?.isLive && progress.d > 0 && (
            <div className="inline-progress" aria-hidden>
              <div className="inline-progress-played" style={{ width: `${Math.min(100, (progress.t / progress.d) * 100)}%` }} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * 자막 트랙 보정. 보통은 cc_lang_pref(화면 언어, 자동 생성 포함)로 YouTube 가 고르고, 그 언어가 없을 때 YouTube 가
 * 목록 첫 트랙(예: 독일어)을 고르면 ccLangs() 순서의 다른 트랙(영어)으로 바꾼다. 아직 트랙이 없으면 건드리지 않는다.
 */
function pickCaptionTrack(p: YTPlayer) {
  try {
    const cur = (p.getOption("captions", "track") as { languageCode?: string } | undefined)?.languageCode;
    const langs = ccLangs();
    if (!cur || langs.includes(cur.split("-")[0])) return;
    const list = (p.getOption("captions", "tracklist") as { languageCode: string }[] | undefined) ?? [];
    for (const l of langs) {
      const t = list.find((x) => x.languageCode.split("-")[0] === l);
      if (t) return p.setOption("captions", "track", { languageCode: t.languageCode });
    }
  } catch {}
}
