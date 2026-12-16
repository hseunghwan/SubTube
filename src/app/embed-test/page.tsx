"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import EmbedFrame from "@/components/EmbedFrame";

// 임베드 플레이어가 로그인/Premium 상태로 광고 없이 나오는지 직접 확인하는 페이지.
// 예: /embed-test?v=dQw4w9WgXcQ
export default function EmbedTestPage() {
  return (
    <Suspense>
      <EmbedTest />
    </Suspense>
  );
}

function EmbedTest() {
  const v = useSearchParams().get("v");
  const id = v && /^[\w-]{11}$/.test(v) ? v : null;
  return (
    <main className="embed-test">
      <h2>임베드 광고 확인</h2>
      <p className="byline" style={{ whiteSpace: "normal" }}>
        광고가 붙는(수익화된) 영상 ID를 <code>?v=</code>로 넣고 몇 번 재생해 보세요. 플레이어 우하단의 YouTube 로고를
        눌렀을 때나 &ldquo;나중에 볼 동영상&rdquo; 버튼이 보이면 로그인 상태가 임베드에 전달된 것입니다.
      </p>
      {id ? (
        <>
          <div className="player">
            <EmbedFrame id={id} title="embed test" />
          </div>
          <p>
            <a className="pill-btn" href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noreferrer">
              youtube.com에서 같은 영상 열기 ↗
            </a>
          </p>
        </>
      ) : (
        <p>영상 ID가 없습니다. 예: <a href="/embed-test?v=dQw4w9WgXcQ">/embed-test?v=dQw4w9WgXcQ</a></p>
      )}
    </main>
  );
}
