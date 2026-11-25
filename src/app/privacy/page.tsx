export const metadata = { title: "개인정보처리방침 · subfeed" };

// OAuth 동의 화면 게시용 개인정보처리방침. subfeed 는 오너 혼자 쓰는 개인 도구다.
export default function PrivacyPage() {
  return (
    <main className="doc-page">
      <h1>개인정보처리방침</h1>
      <p className="byline">subfeed (subfeed.cycle1223.com) · 시행일 2026-11-26</p>

      <h2>어떤 서비스인가</h2>
      <p>
        subfeed 는 운영자 본인이 YouTube 구독 채널 중 고른 채널의 새 영상만 모아 보기 위해 만든 개인용 도구입니다.
        허용 목록에 등록된 Google 계정만 로그인할 수 있고, 일반 사용자에게 제공하는 서비스가 아닙니다.
      </p>

      <h2>요청하는 권한과 쓰는 곳</h2>
      <ul>
        <li>
          <b>이메일 주소, 계정 ID(openid, email)</b>: 허용된 계정인지 확인하고 사용자별 설정을 구분하는 데만 씁니다.
        </li>
        <li>
          <b>YouTube 읽기 전용(youtube.readonly)</b>: 내 구독 채널 목록과 영상 길이·조회수를 읽어 피드를 만드는 데만
          씁니다. 구독, 댓글, 재생목록 등 어떤 것도 변경하지 않습니다.
        </li>
      </ul>

      <h2>저장하는 정보</h2>
      <p>
        OAuth 토큰, 구독 채널 목록, 피드에 넣을 채널 선택과 화면 설정을 운영자의 서버에 파일로 저장합니다. 이
        정보는 제3자에게 제공하거나 판매하지 않으며, 광고·분석·학습 목적으로 쓰지 않습니다. Google API 에서 받은
        정보의 사용은{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">
          Google API 서비스 사용자 데이터 정책
        </a>
        (제한적 사용 요건 포함)을 따릅니다.
      </p>

      <h2>삭제와 권한 철회</h2>
      <p>
        <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">
          Google 계정 → 서드파티 연결
        </a>
        에서 언제든 subfeed 의 접근 권한을 철회할 수 있습니다. 저장된 데이터 삭제는 아래 연락처로 요청하면 지체 없이
        삭제합니다.
      </p>

      <h2>연락처</h2>
      <p>hyunsh.cycle@gmail.com</p>
    </main>
  );
}
