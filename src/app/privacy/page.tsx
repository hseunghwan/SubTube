import LegalDoc from "@/components/LegalDoc";

export const metadata = { title: "개인정보처리방침 · SubTube" };

const TITLE = { ko: "개인정보처리방침", en: "Privacy Policy" };

// OAuth 심사용 개인정보처리방침. YouTube API Services 개발자 정책이 요구하는 항목(사용·저장·공유·삭제)을 담는다.
// 한국어판과 영어판의 내용은 같아야 한다. 한쪽을 고치면 다른 쪽도 고친다.
export default function PrivacyPage() {
  return <LegalDoc title={TITLE} ko={<PrivacyKo />} en={<PrivacyEn />} />;
}

const ext = { target: "_blank", rel: "noreferrer" } as const;

function PrivacyKo() {
  return (
    <>
      <h1>개인정보처리방침</h1>
      <p className="byline">SubTube (subtube.cycle1223.com) · 시행일 2026-12-16</p>

      <p>
        SubTube 는 YouTube API Services 를 사용합니다. SubTube 를 사용하면{" "}
        <a href="https://www.youtube.com/t/terms" {...ext}>YouTube 서비스 약관</a>에 동의하게 되며, Google 의 정보 처리는{" "}
        <a href="https://policies.google.com/privacy" {...ext}>Google 개인정보처리방침</a>을 따릅니다.
      </p>

      <h2>1. 요청하는 권한</h2>
      <ul>
        <li>
          <b>openid, email</b>: 로그인한 계정의 Google 계정 ID 와 이메일. 로그인한 사람을 식별하고 사용자별 데이터를
          구분하는 데만 씁니다.
        </li>
        <li>
          <b>https://www.googleapis.com/auth/youtube.force-ssl</b>: 아래 일에만 씁니다.
          <ul>
            <li>
              읽기: 내 구독 채널 목록(subscriptions.list mine=true), 직접 추가한 채널의 이름·썸네일(channels.list), 피드 영상의
              길이·조회수·좋아요 수·라이브 여부(videos.list), 시청 화면에 보여 줄 채널 주인의 댓글(commentThreads.list), 내 재생목록
              목록(playlists.list)과 내 좋아요 상태(videos.getRating).
            </li>
            <li>
              쓰기(내가 버튼을 누를 때만, 그 영상 하나에 대해): 좋아요·싫어요·평가 취소(videos.rate), 재생목록에 넣기·빼기
              (playlistItems.insert/delete), 내가 이름을 정한 재생목록 만들기(playlists.insert).
            </li>
            <li>
              하지 않는 일: 영상·댓글·자막을 올리거나 고치거나 지우지 않고, 구독을 바꾸지 않으며, 사용자가 누르지 않은 쓰기는
              하지 않습니다.
            </li>
          </ul>
        </li>
      </ul>

      <h2>2. 저장하는 정보</h2>
      <ul>
        <li>OAuth 액세스 토큰·리프레시 토큰</li>
        <li>구독 채널 목록(채널 ID, 이름, 썸네일 URL)</li>
        <li>내 YouTube 채널 썸네일 URL(상단 프로필 사진, channels.list mine=true)</li>
        <li>피드에 넣기로 고른 채널 ID, 화면 설정</li>
        <li>피드 검색창에 입력한 최근 검색어(최대 30개, 개별 삭제 가능)</li>
        <li>구독하지 않고 직접 추가한 채널(채널 ID, 이름, 썸네일 URL)</li>
      </ul>
      <p>
        이 정보는 운영자의 서버에 사용자별 파일로만 저장되고(접근 권한 600), 다른 사용자는 볼 수 없으며 다른 사용자나 제3자에게
        공개·공유·판매하지 않으며 광고·분석·AI 학습에 쓰지 않습니다(오류 보고는 4절, 이용 통계는 5절 참고, 어느 쪽에도 이 정보는
        담기지 않습니다). 영상 목록은 채널의 공개 RSS 와 YouTube API 응답으로 매번 만들고 영상 길이·조회수는 최대 1시간
        메모리에만 캐시합니다.
      </p>
      <p>
        Google API 에서 받은 정보의 사용과 다른 앱으로의 전송은{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" {...ext}>
          Google API 서비스 사용자 데이터 정책
        </a>
        (Limited Use 요건 포함)를 따릅니다.
      </p>

      <h2>3. 데이터 보호</h2>
      <p>OAuth 토큰과 이메일 같은 민감한 정보는 다음과 같이 보호합니다.</p>
      <ul>
        <li>
          <b>전송 중 암호화</b>: 모든 통신은 HTTPS(TLS)로만 오갑니다. 서버는 외부에 포트를 열지 않고 로컬 주소(127.0.0.1)에서만
          듣고, 암호화된 Cloudflare Tunnel 을 거쳐서만 접속됩니다. Google API 호출도 모두 HTTPS 입니다.
        </li>
        <li>
          <b>저장 시 암호화</b>: 데이터는 전체 디스크 암호화(FileVault, AES-XTS)가 켜진 운영자 서버의 디스크에 저장됩니다.
        </li>
        <li>
          <b>접근 제한</b>: 사용자 파일은 서버 프로세스 계정만 읽을 수 있고(파일 권한 600, 폴더 700), 운영자 외에는 서버에 접근할 수
          없습니다. 운영자는 장애 대응이나 사용자의 삭제 요청 처리 외에는 사용자 데이터를 열람하지 않습니다.
        </li>
        <li>
          <b>토큰은 서버에만</b>: OAuth 토큰은 서버에서만 쓰고 브라우저나 앱으로 보내지 않으며 로그에 남기지 않습니다. 로그인할 때는
          무작위 state 값으로 요청 위조를 막습니다.
        </li>
        <li>
          <b>세션 보호</b>: 로그인 세션 쿠키는 HMAC-SHA256 으로 서명되어 위조할 수 없고, HttpOnly·Secure·SameSite=Lax 로
          설정됩니다.
        </li>
        <li>
          <b>최소 수집</b>: 기능에 필요한 정보만 저장하고, 연결을 해제하면 토큰을 Google 에서 철회한 뒤 파일을 즉시 지웁니다.
        </li>
        <li>
          <b>사고 대응</b>: 데이터 유출이 확인되면 해당 토큰을 즉시 철회하고, 영향을 받은 사용자에게 지체 없이 이메일로 알립니다.
        </li>
      </ul>

      <h2>4. 오류 보고</h2>
      <p>
        서비스가 오류를 내거나 안드로이드 앱이 비정상 종료되면, 고치기 위해 오류 보고를 오류 모니터링 서비스 Sentry(Functional
        Software, Inc., 미국,{" "}
        <a href="https://sentry.io/privacy/" {...ext}>
          Sentry 개인정보처리방침
        </a>
        )로 보냅니다. 보고에는 오류 메시지, 스택 트레이스, 발생한 페이지 경로, 브라우저·앱 버전, 기기 모델과 OS 버전만 담깁니다.
        이메일, Google 계정 ID, OAuth 토큰, 쿠키, 검색어나 고른 채널 같은 계정 내용, 화면 캡처는 보내기 전에 지우거나 아예
        모으지 않으며, IP 주소도 저장하지 않게 설정했습니다. 오류 보고는 문제를 고치는 데만 쓰고 광고·추적에 쓰지 않으며, Sentry 의
        보관 기간(최대 90일)이 지나면 지워집니다.
      </p>

      <h2>5. 이용 통계(Google Analytics)</h2>
      <p>
        어떤 화면이 쓰이고 사람들이 어디서 멈추는지 알기 위해 Google Analytics(Google LLC, 미국,{" "}
        <a href="https://policies.google.com/technologies/partner-sites" {...ext}>
          Google의 사이트·앱 데이터 사용 안내
        </a>
        )를 씁니다. cycle1223.com 과 같은 Google Analytics 속성을 쓰므로 두 사이트를 오가는 방문은 한 방문자로 집계됩니다.
        Google Analytics 가 모으는 것은 다음뿐입니다.
      </p>
      <ul>
        <li>본 페이지 주소와 들어온 경로(유입 사이트, 링크의 utm 캠페인 값)</li>
        <li>
          정해진 이름의 사용 이벤트: 로그인 버튼 누름, 가입·로그인 완료, 처음 채널을 고름, 동영상 재생(어느 화면에서 재생했는지와
          처음 재생인지만). 고른 채널 수 같은 개수는 보내지만 채널 이름·영상 제목·영상 ID·검색어는 보내지 않습니다.
        </li>
        <li>기기 종류, 운영체제, 브라우저, 화면 크기, 언어, 웹·홈 화면 앱·안드로이드 앱 중 어디서 쓰는지</li>
        <li>IP 주소로 추정한 대략적인 위치(국가·도시). Google Analytics 는 위치를 정한 뒤 IP 주소를 저장하지 않습니다.</li>
        <li>
          브라우저 쿠키(_ga, _ga_*)에 저장되는 무작위 식별자. 같은 브라우저의 방문을 이어 보는 데만 쓰이며 계정과 연결하지
          않습니다.
        </li>
      </ul>
      <p>
        이메일, 이름, Google 계정 ID, OAuth 토큰, 구독 목록, 고른 채널, 검색어 같은 계정 내용은 Google Analytics 로 보내지
        않습니다. 통계는 서비스를 고치는 데만 쓰고 광고에 쓰지 않으며, Google 신호·광고 개인화는 켜지 않았습니다. Google
        Analytics 는 이벤트 단위 데이터를 2개월, 사용자 단위 데이터를 마지막 방문부터 14개월 보관한 뒤 지웁니다. 원하지
        않으면{" "}
        <a href="https://tools.google.com/dlpage/gaoptout" {...ext}>
          Google Analytics 차단 브라우저 부가기능
        </a>
        을 설치하거나 브라우저에서 이 사이트의 쿠키를 차단하세요. 그래도 SubTube 는 그대로 쓸 수 있습니다.
      </p>

      <h2>6. 쿠키</h2>
      <p>
        로그인 상태를 유지하는 서명된 세션 쿠키와, 5절의 Google Analytics 쿠키(_ga, _ga_*)를 씁니다. 로그인하는 동안에는 로그인
        요청을 확인하는 짧은 쿠키가 몇 분 동안 생겼다 지워집니다. 광고 쿠키는 없습니다. 재생에는 YouTube 임베드 플레이어가
        쓰이며 그 쿠키는 YouTube 정책을 따릅니다.
      </p>

      <h2>7. 보관 기간과 삭제</h2>
      <p>저장한 정보는 계정을 연결해 두는 동안만 보관하고, 아래 방법 중 하나로 언제든 지울 수 있습니다.</p>
      <ul>
        <li>
          <b>앱에서 바로 삭제</b>: 오른쪽 위 계정 메뉴 → &lsquo;연결 해제 및 데이터 삭제&rsquo;. Google 토큰을 철회하고 서버에
          저장한 내 파일(토큰, 구독 목록, 고른 채널, 설정, 검색어)을 즉시 지우며 로그아웃합니다. YouTube 계정에 남긴
          좋아요·재생목록은 YouTube 의 데이터라 그대로 남습니다.
        </li>
        <li>
          <b>Google 에서 권한 철회</b>:{" "}
          <a href="https://myaccount.google.com/connections" {...ext}>
            Google 계정의 외부 앱 연결 관리
          </a>
          에서 SubTube 의 접근을 철회할 수 있습니다. 철회하면 저장된 토큰은 더 이상 쓸 수 없고, 서버는 다음 요청에서 거부된
          토큰을 지웁니다. 나머지 파일까지 지우려면 위 앱 메뉴나 이메일 요청을 쓰세요.
        </li>
        <li>
          <b>이메일 요청</b>: 아래 이메일로 로그인한 Google 계정 이메일을 적어 요청하면 7일 안에 그 계정의 데이터를 모두 지우고
          회신합니다.
        </li>
        <li>API 데이터 갱신: 저장한 구독 목록은 사용자가 다시 가져오기를 누르거나 30일이 지나면 새로 받습니다.</li>
      </ul>

      <h2>8. 연락처</h2>
      <p>hyunsh.cycle@gmail.com</p>
    </>
  );
}

function PrivacyEn() {
  return (
    <>
      <h1>Privacy Policy</h1>
      <p className="byline">SubTube (subtube.cycle1223.com) · Effective 2026-12-16</p>

      <p>
        SubTube uses YouTube API Services. By using SubTube you agree to the{" "}
        <a href="https://www.youtube.com/t/terms" {...ext}>YouTube Terms of Service</a>, and Google&apos;s handling of your
        information is governed by the <a href="https://policies.google.com/privacy" {...ext}>Google Privacy Policy</a>.
      </p>

      <h2>1. Scopes we request</h2>
      <ul>
        <li>
          <b>openid, email</b>: Your Google account ID and email, used only to identify you and to keep each user&apos;s
          data separate.
        </li>
        <li>
          <b>https://www.googleapis.com/auth/youtube.force-ssl</b>: Used only for the following.
          <ul>
            <li>
              Reading your subscriptions, channel names and thumbnails, video details and like counts, the channel
              owner&apos;s pinned comment, your playlists and your rating of a video.
            </li>
            <li>
              Writing, only when you tap the button and only for that one video: like, dislike or clear your rating, add it
              to or remove it from a playlist, or create a playlist you name.
            </li>
            <li>
              SubTube never uploads, edits or deletes videos, comments or captions, never changes your subscriptions, and
              never writes anything you did not tap.
            </li>
          </ul>
        </li>
      </ul>

      <h2>2. Data we store</h2>
      <ul>
        <li>OAuth access and refresh tokens</li>
        <li>Your subscription list (channel ID, title, thumbnail URL)</li>
        <li>Your own channel&apos;s thumbnail URL, shown as your profile picture</li>
        <li>The channel IDs you picked and your display settings</li>
        <li>Your recent feed searches (up to 30, each can be deleted)</li>
        <li>Channels you added by ID without subscribing (channel ID, title, thumbnail URL)</li>
      </ul>
      <p>
        This data is stored only on the operator&apos;s server in a per-user file (permission 600). It is never shown to
        other users, shared with or sold to third parties, or used for advertising, analytics or model training (error
        reports in section 4 and usage statistics in section 5 never contain it). Video metadata (duration, view count) is
        cached in memory for at most one hour.
      </p>
      <p>
        SubTube&apos;s use and transfer of information received from Google APIs adheres to the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" {...ext}>
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements.
      </p>

      <h2>3. How we protect your data</h2>
      <p>We protect sensitive data such as OAuth tokens and your email address as follows.</p>
      <ul>
        <li>
          <b>Encryption in transit</b>: all traffic uses HTTPS (TLS) only. The server opens no public ports, listens only
          on 127.0.0.1 and is reached only through an encrypted Cloudflare Tunnel. All Google API calls use HTTPS.
        </li>
        <li>
          <b>Encryption at rest</b>: data is stored on the operator&apos;s server disk with full-disk encryption
          (FileVault, AES-XTS) enabled.
        </li>
        <li>
          <b>Access control</b>: user files are readable only by the server process account (file mode 600, folder 700),
          and no one but the operator can access the server. The operator does not look at user data except to fix a
          problem or to handle a deletion request.
        </li>
        <li>
          <b>Tokens stay on the server</b>: OAuth tokens are used only on the server, never sent to the browser or app,
          and never written to logs. Sign-in uses a random state value to prevent request forgery.
        </li>
        <li>
          <b>Session protection</b>: the session cookie is signed with HMAC-SHA256 so it cannot be forged, and is set
          HttpOnly, Secure and SameSite=Lax.
        </li>
        <li>
          <b>Data minimization</b>: we store only what the features need; when you disconnect, the token is revoked at
          Google and your file is deleted immediately.
        </li>
        <li>
          <b>Incident response</b>: if a data breach is found, we revoke the affected tokens right away and notify
          affected users by email without undue delay.
        </li>
      </ul>

      <h2>4. Error reports</h2>
      <p>
        When the service hits an error or the Android app crashes, an error report is sent to the error-monitoring
        service <a href="https://sentry.io/privacy/" {...ext}>Sentry</a> (Functional Software, Inc., USA) so we can fix
        it. A report contains only the error message, stack trace, page path, browser or app version, device model and OS
        version. Your email, Google account ID, OAuth tokens, cookies, account content such as searches or picked
        channels, and screenshots are removed before sending or never collected, and IP addresses are not stored. Error
        reports are used only to fix problems, never for advertising or tracking, and are deleted after Sentry&apos;s
        retention period (at most 90 days).
      </p>

      <h2>5. Usage statistics (Google Analytics)</h2>
      <p>
        We use <a href="https://policies.google.com/technologies/partner-sites" {...ext}>Google Analytics</a> (Google LLC,
        USA) to learn which screens are used and where people stop. SubTube shares one Google Analytics property with
        cycle1223.com, so a visit that moves between the two sites counts as one visitor. Google Analytics collects only:
      </p>
      <ul>
        <li>The pages you view and how you arrived (referring site and the link&apos;s utm campaign values)</li>
        <li>
          Fixed usage events: tapping the sign-in button, finishing sign-up or sign-in, picking channels for the first
          time, and playing a video (only which screen it played in and whether it was your first play). Counts such as
          how many channels you picked are sent; channel names, video titles, video IDs and searches are not.
        </li>
        <li>
          Device type, operating system, browser, screen size, language, and whether you use the website, the home-screen
          app or the Android app
        </li>
        <li>
          Approximate location (country, city) derived from your IP address. Google Analytics does not store the IP
          address after deriving it.
        </li>
        <li>
          A random identifier stored in browser cookies (_ga, _ga_*), used only to connect visits from the same browser
          and never linked to your account.
        </li>
      </ul>
      <p>
        Your email, name, Google account ID, OAuth tokens, subscription list, picked channels, searches and other account
        content are never sent to Google Analytics. The statistics are used only to improve the service, never for
        advertising, and Google signals and ad personalization are off. Google Analytics keeps event-level data for 2
        months and user-level data for 14 months after your last visit, then deletes it. To opt out, install the{" "}
        <a href="https://tools.google.com/dlpage/gaoptout" {...ext}>
          Google Analytics Opt-out Browser Add-on
        </a>{" "}
        or block cookies for this site in your browser; SubTube keeps working either way.
      </p>

      <h2>6. Cookies</h2>
      <p>
        A signed session cookie keeps you signed in, and Google Analytics sets the cookies described in section 5 (_ga,
        _ga_*). While you sign in, short-lived cookies that check the sign-in request exist for a few minutes and are then
        removed. No advertising cookies. The YouTube embedded player sets its own cookies under YouTube&apos;s policy.
      </p>

      <h2>7. Retention and deletion</h2>
      <p>We keep your data only while your account is connected, and you can delete it at any time in any of these ways.</p>
      <ul>
        <li>
          <b>In the app</b>: account menu → &ldquo;Disconnect and delete data&rdquo;. This revokes the Google token,
          immediately deletes your file on our server (tokens, subscription list, picked channels, settings, searches) and
          signs you out. Likes and playlists you made on YouTube stay on YouTube.
        </li>
        <li>
          <b>From Google</b>: revoke SubTube&apos;s access in your Google Account&apos;s{" "}
          <a href="https://myaccount.google.com/connections" {...ext}>
            third-party connections
          </a>
          . The stored token stops working right away; to delete the rest of your file, use the in-app option or email us.
        </li>
        <li>
          <b>By email</b>: send us the Google account email you signed in with and we delete all of its data within 7 days
          and confirm by reply.
        </li>
        <li>Stored API data is refreshed on request or after 30 days.</li>
      </ul>

      <h2>8. Contact</h2>
      <p>hyunsh.cycle@gmail.com</p>
    </>
  );
}
