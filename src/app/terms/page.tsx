import LegalDoc from "@/components/LegalDoc";

export const metadata = { title: "이용약관 · SubTube" };

const TITLE = { ko: "이용약관", en: "Terms of Service" };

export default function TermsPage() {
  return <LegalDoc title={TITLE} ko={<TermsKo />} en={<TermsEn />} />;
}

function TermsKo() {
  return (
    <>
      <h1>이용약관</h1>
      <p className="byline">SubTube (subtube.cycle1223.com) · 시행일 2026-12-13</p>

      <h2>1. 서비스</h2>
      <p>
        SubTube 는 사용자의 YouTube 구독 채널 중 사용자가 고른 채널의 최신 영상을 모아 보여주는 무료 웹 서비스입니다.
        영상은 YouTube 공식 임베드 플레이어로 재생되며, SubTube 는 영상을 저장하거나 다시 배포하지 않습니다.
      </p>

      <h2>2. YouTube 약관</h2>
      <p>
        SubTube 는 YouTube API Services 를 사용합니다. SubTube 를 사용하면{" "}
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">
          YouTube 서비스 약관
        </a>
        에 동의하는 것으로 봅니다. Google 의 정보 처리는{" "}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
          Google 개인정보처리방침
        </a>
        을 따릅니다.
      </p>

      <h2>3. 이용 자격</h2>
      <p>
        이메일 인증이 끝난 Google 계정이면 누구나 쓸 수 있습니다. 서비스와 공유 API 할당량을 지키기 위해 계정별 요청 수를
        제한하며, 자동화된 대량 요청이나 남용이 확인되면 해당 계정의 이용을 막을 수 있습니다.
      </p>

      <h2>4. 연결 해제</h2>
      <p>
        계정 메뉴의 &lsquo;연결 해제 및 데이터 삭제&rsquo;를 누르면 Google 권한이 철회되고 서버에 저장된 내 데이터가 모두
        삭제됩니다. 자세한 내용은 <a href="/privacy">개인정보처리방침</a>을 보세요.
      </p>

      <h2>5. 면책</h2>
      <p>서비스는 있는 그대로 제공되며, 예고 없이 변경되거나 중단될 수 있습니다.</p>

      <h2>6. 연락처</h2>
      <p>hyunsh.cycle@gmail.com</p>
    </>
  );
}

function TermsEn() {
  return (
    <>
      <h1>Terms of Service</h1>
      <p className="byline">SubTube (subtube.cycle1223.com) · Effective 2026-12-13</p>

      <h2>1. The service</h2>
      <p>
        SubTube is a free web service that shows recent videos from the YouTube channels you subscribe to and choose to
        include. Videos play in the official YouTube embedded player; SubTube never stores or redistributes video
        content.
      </p>

      <h2>2. YouTube Terms</h2>
      <p>
        SubTube uses YouTube API Services. By using SubTube you agree to be bound by the{" "}
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">
          YouTube Terms of Service
        </a>
        . Google&apos;s handling of your information is governed by the{" "}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
          Google Privacy Policy
        </a>
        .
      </p>

      <h2>3. Eligibility</h2>
      <p>
        Anyone with a verified Google account can use SubTube. Requests are rate-limited per account to protect the
        service and its shared API quota, and accounts that send automated bulk requests or otherwise abuse the service
        may be blocked.
      </p>

      <h2>4. Disconnecting</h2>
      <p>
        &ldquo;Disconnect and delete data&rdquo; in the account menu revokes SubTube&apos;s Google access and deletes all
        data stored for your account. See the <a href="/privacy">Privacy Policy</a>.
      </p>

      <h2>5. Disclaimer</h2>
      <p>The service is provided as is and may change or stop at any time.</p>

      <h2>6. Contact</h2>
      <p>hyunsh.cycle@gmail.com</p>
    </>
  );
}
