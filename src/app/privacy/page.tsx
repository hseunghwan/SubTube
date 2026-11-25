export const metadata = { title: "개인정보처리방침 · subfeed" };

// OAuth 심사용 개인정보처리방침. YouTube API Services 개발자 정책이 요구하는 항목(사용·저장·공유·삭제)을 담는다.
export default function PrivacyPage() {
  return (
    <main className="doc-page">
      <h1>개인정보처리방침 / Privacy Policy</h1>
      <p className="byline">subfeed (subfeed.cycle1223.com) · 시행일 / Effective 2026-11-26</p>

      <p>
        subfeed 는 YouTube API Services 를 사용합니다. subfeed 를 사용하면{" "}
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">YouTube 서비스 약관</a>에 동의하게
        되며, Google 의 정보 처리는{" "}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Google 개인정보처리방침</a>을
        따릅니다.
      </p>
      <p lang="en">
        subfeed uses YouTube API Services. By using subfeed you agree to the{" "}
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">YouTube Terms of Service</a>, and
        Google&apos;s handling of your information is governed by the{" "}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Google Privacy Policy</a>.
      </p>

      <h2>1. 요청하는 권한 / Scopes we request</h2>
      <ul>
        <li>
          <b>openid, email</b>: 로그인한 계정의 Google 계정 ID 와 이메일. 허용된 계정인지 확인하고 사용자별 데이터를
          구분하는 데만 씁니다. / Your Google account ID and email, used only to check that the account is allowed and
          to keep each user&apos;s data separate.
        </li>
        <li>
          <b>https://www.googleapis.com/auth/youtube.force-ssl</b>: 아래 일에만 씁니다. / Used only for the following.
          <ul>
            <li>
              읽기: 내 구독 채널 목록(subscriptions.list mine=true), 직접 추가한 채널의 이름·썸네일(channels.list), 피드 영상의
              길이·조회수·좋아요 수·라이브 여부(videos.list), 시청 화면에 보여 줄 채널 주인의 댓글(commentThreads.list), 내 재생목록
              목록(playlists.list)과 내 좋아요 상태(videos.getRating). / Reading your subscriptions, channel names and
              thumbnails, video details and like counts, the channel owner&apos;s pinned comment, your playlists and your
              rating of a video.
            </li>
            <li>
              쓰기(내가 버튼을 누를 때만, 그 영상 하나에 대해): 좋아요·싫어요·평가 취소(videos.rate), 재생목록에 넣기·빼기
              (playlistItems.insert/delete), 내가 이름을 정한 재생목록 만들기(playlists.insert). / Writing, only when you tap
              the button and only for that one video: like, dislike or clear your rating, add it to or remove it from a
              playlist, or create a playlist you name.
            </li>
            <li>
              하지 않는 일: 영상·댓글·자막을 올리거나 고치거나 지우지 않고, 구독을 바꾸지 않으며, 사용자가 누르지 않은 쓰기는
              하지 않습니다. / subfeed never uploads, edits or deletes videos, comments or captions, never changes your
              subscriptions, and never writes anything you did not tap.
            </li>
          </ul>
        </li>
      </ul>

      <h2>2. 저장하는 정보 / Data we store</h2>
      <ul>
        <li>OAuth 액세스 토큰·리프레시 토큰 / OAuth access and refresh tokens</li>
        <li>구독 채널 목록(채널 ID, 이름, 썸네일 URL) / Your subscription list (channel ID, title, thumbnail URL)</li>
        <li>
          내 YouTube 채널 썸네일 URL(상단 프로필 사진, channels.list mine=true) / Your own channel&apos;s thumbnail URL,
          shown as your profile picture
        </li>
        <li>피드에 넣기로 고른 채널 ID, 화면 설정 / The channel IDs you picked and your display settings</li>
        <li>피드 검색창에 입력한 최근 검색어(최대 30개, 개별 삭제 가능) / Your recent feed searches (up to 30, each can be deleted)</li>
        <li>
          구독하지 않고 직접 추가한 채널(채널 ID, 이름, 썸네일 URL) / Channels you added by ID without subscribing
          (channel ID, title, thumbnail URL)
        </li>
      </ul>
      <p>
        이 정보는 운영자의 서버에 사용자별 파일로만 저장되고(접근 권한 600), 다른 사용자나 제3자에게 공개·공유·판매하지
        않으며 광고·분석·AI 학습에 쓰지 않습니다. 영상 목록은 채널의 공개 RSS 와 YouTube API 응답으로 매번 만들고
        영상 길이·조회수는 최대 1시간 메모리에만 캐시합니다.
      </p>
      <p lang="en">
        This data is stored only on the operator&apos;s server in a per-user file (permission 600). It is never shown to
        other users, shared with or sold to third parties, or used for advertising, analytics or model training. Video
        metadata (duration, view count) is cached in memory for at most one hour.
      </p>
      <p>
        Google API 에서 받은 정보의 사용과 다른 앱으로의 전송은{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">
          Google API Services User Data Policy
        </a>
        (Limited Use 요건 포함)를 따릅니다. / subfeed&apos;s use and transfer of information received from Google APIs
        adheres to the Google API Services User Data Policy, including the Limited Use requirements.
      </p>

      <h2>3. 쿠키 / Cookies</h2>
      <p>
        로그인 상태를 유지하는 서명된 세션 쿠키 하나만 씁니다(HttpOnly, Secure). 추적·광고 쿠키는 없습니다. 재생에는
        YouTube 임베드 플레이어가 쓰이며 그 쿠키는 YouTube 정책을 따릅니다. / A single signed session cookie keeps you
        signed in. No tracking or advertising cookies. The YouTube embedded player sets its own cookies under
        YouTube&apos;s policy.
      </p>

      <h2>4. 보관 기간과 삭제 / Retention and deletion</h2>
      <ul>
        <li>
          권한 철회: <a href="https://security.google.com/settings/security/permissions" target="_blank" rel="noreferrer">Google 계정 → 보안 → 서드파티 액세스</a>
          에서 subfeed 의 접근을 언제든 철회할 수 있습니다. 철회하면 저장된 토큰은 더 이상 쓸 수 없고, 다음 접근 때
          서버에서 지워집니다. / You can revoke subfeed&apos;s access at any time from the Google security settings page.
        </li>
        <li>
          데이터 삭제: 아래 이메일로 요청하면 7일 안에 해당 계정의 파일(토큰, 구독 목록, 선택)을 모두 삭제합니다. /
          Email us and we delete all stored data for your account within 7 days.
        </li>
        <li>
          API 데이터 갱신: 저장한 구독 목록은 사용자가 다시 가져오기를 누르거나 30일이 지나면 새로 받고, 사용자가 접근을
          철회했거나 계정이 허용 목록에서 빠지면 삭제합니다. / Stored API data is refreshed on request or after 30
          days, and deleted when access is revoked or the account is removed from the allow list.
        </li>
      </ul>

      <h2>5. 연락처 / Contact</h2>
      <p>hyunsh.cycle@gmail.com</p>
    </main>
  );
}
