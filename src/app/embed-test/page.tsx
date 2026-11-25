import EmbedFrame from "@/components/EmbedFrame";

export const metadata = { title: "임베드 확인 · subfeed" };

// 임베드 플레이어가 로그인/Premium 상태로 광고 없이 나오는지 직접 확인하는 페이지.
// 예: /embed-test?v=dQw4w9WgXcQ
export default async function EmbedTest({ searchParams }: PageProps<"/embed-test">) {
  const v = (await searchParams).v;
  const id = typeof v === "string" && /^[\w-]{11}$/.test(v) ? v : null;
  return (
    <main className="page" style={{ maxWidth: 1000, margin: "0 auto" }}>
      <h2>임베드 광고 확인</h2>
      <p className="sub">
        광고가 붙는(수익화된) 영상 ID를 <code>?v=</code>로 넣고 몇 번 재생해 보세요. 플레이어 우하단의 YouTube 로고를
        눌렀을 때나 &ldquo;나중에 볼 동영상&rdquo; 버튼이 보이면 로그인 상태가 임베드에 전달된 것입니다.
      </p>
      {id ? (
        <>
          <div className="player-frame" style={{ borderRadius: 12, overflow: "hidden" }}>
            <EmbedFrame id={id} title="embed test" />
          </div>
          <p>
            <a className="btn" href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noreferrer">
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
