export const metadata = { title: "이용약관 · subfeed" };

export default function TermsPage() {
  return (
    <main className="doc-page">
      <h1>이용약관 / Terms of Service</h1>
      <p className="byline">subfeed (subfeed.cycle1223.com) · 시행일 / Effective 2026-11-26</p>

      <h2>1. 서비스</h2>
      <p>
        subfeed 는 사용자의 YouTube 구독 채널 중 사용자가 고른 채널의 최신 영상을 모아 보여주는 개인용 도구입니다.
        영상은 YouTube 공식 임베드 플레이어로 재생되며, subfeed 는 영상을 저장하거나 다시 배포하지 않습니다.
      </p>
      <p lang="en">
        subfeed is a personal tool that shows recent videos from the YouTube channels you subscribe to and choose to
        include. Videos play in the official YouTube embedded player; subfeed never stores or redistributes video
        content.
      </p>

      <h2>2. YouTube 약관 / YouTube Terms</h2>
      <p>
        subfeed 는 YouTube API Services 를 사용합니다. subfeed 를 사용하면{" "}
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">
          YouTube 서비스 약관(YouTube Terms of Service)
        </a>
        에 동의하는 것으로 봅니다. Google 의 정보 처리는{" "}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
          Google 개인정보처리방침(Google Privacy Policy)
        </a>
        을 따릅니다.
      </p>
      <p lang="en">By using subfeed you agree to be bound by the YouTube Terms of Service linked above.</p>

      <h2>3. 이용 자격 / Eligibility</h2>
      <p>운영자가 허용한 Google 계정만 로그인할 수 있습니다. / Only Google accounts allowed by the operator can sign in.</p>

      <h2>4. 면책 / Disclaimer</h2>
      <p>
        서비스는 있는 그대로 제공되며, 예고 없이 변경되거나 중단될 수 있습니다. / The service is provided as is and may
        change or stop at any time.
      </p>

      <h2>5. 연락처 / Contact</h2>
      <p>hyunsh.cycle@gmail.com</p>
    </main>
  );
}
