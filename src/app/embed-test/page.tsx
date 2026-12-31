"use client";

/* 화면이 꺼진 WebView 에서 오디오가 왜 멈추는지 가르는 대조 실험 페이지(app/android README 에 적어 둔 사용법).
 * 로컬 오디오/영상과 원격 스트림을 같은 조건으로 재생하고, 1 초마다 남은 버퍼를 화면에 적는다. */
import { useEffect, useRef, useState } from "react";

type Row = { name: string; src: string; kind: "audio" | "video" };

const ROWS: Row[] = [
  { name: "A 로컬 오디오(mp3)", src: "/audio-test.mp3", kind: "audio" },
  { name: "C 원격 영상(mp4)", src: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4", kind: "video" },
];

function bufferedAhead(el: HTMLMediaElement): number {
  for (let i = 0; i < el.buffered.length; i++) {
    if (el.buffered.start(i) <= el.currentTime && el.currentTime <= el.buffered.end(i)) return el.buffered.end(i) - el.currentTime;
  }
  return 0;
}

export default function EmbedTest() {
  const refs = useRef<(HTMLAudioElement | HTMLVideoElement | null)[]>([]);
  const [, setTick] = useState(0);
  useEffect(() => {
    const iv = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(iv);
  }, []);

  return (
    <main style={{ padding: 16, display: "grid", gap: 24 }}>
      <h1>백그라운드 오디오 대조</h1>
      {ROWS.map((r, i) => (
        <section key={r.name}>
          <h2 style={{ fontSize: 14 }}>{r.name}</h2>
          {r.kind === "audio" ? (
            <audio controls src={r.src} ref={(el) => void (refs.current[i] = el)} />
          ) : (
            <video controls playsInline src={r.src} ref={(el) => void (refs.current[i] = el)} style={{ width: 240 }} />
          )}
          <Status getEl={() => refs.current[i]} />
        </section>
      ))}
    </main>
  );
}

function Status({ getEl }: { getEl: () => HTMLMediaElement | null }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const iv = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(iv);
  }, []);
  const el = getEl();
  if (!el) return <pre>준비 중</pre>;
  return (
    <pre style={{ fontSize: 12 }}>
      {JSON.stringify({ t: Math.round(el.currentTime), buffered: Math.round(bufferedAhead(el)), paused: el.paused, readyState: el.readyState })}
    </pre>
  );
}
