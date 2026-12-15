import Link from "next/link";
import { Logo } from "./Icons";

/** 로그인 전 공개 홈페이지: 앱 설명과 정책 링크. OAuth 심사의 '앱 홈페이지' 요건을 겸한다. */
export default function Landing({ authError }: { authError?: string }) {
  return (
    <main className="landing">
      {authError === "not_allowed" && (
        <div className="notice">이 Google 계정으로는 로그인할 수 없습니다. 이메일 인증이 끝난 Google 계정으로 다시 로그인하세요.</div>
      )}
      <div className="landing-hero">
        <Logo size={104} />
        <h1>SubTube</h1>
        <p className="landing-lead">
          YouTube 구독은 그대로 두고, 내가 고른 채널의 새 영상만 모아 보는 피드.
          <br />
          <span lang="en">A free YouTube feed that shows only the subscribed channels you pick. Anyone with a Google account can use it.</span>
        </p>
        <a className="pill-outline" href="/api/auth/login" data-ga-placement="landing">
          <span className="g-circle">G</span> Google 계정으로 로그인 / Sign in with Google
        </a>
      </div>

      <section className="landing-grid">
        <div>
          <h2>어떻게 동작하나요</h2>
          <ol>
            <li>Google 계정으로 로그인하면 내 YouTube 구독 채널 목록을 가져옵니다.</li>
            <li>피드에 넣을 채널만 체크합니다. 구독을 취소하거나 바꾸지 않습니다.</li>
            <li>내가 누를 때만 좋아요·싫어요를 남기거나 영상을 내 재생목록에 저장합니다.</li>
            <li>고른 채널의 최신 영상이 시간순 그리드로 보이고, 누르면 YouTube 임베드 플레이어로 재생됩니다.</li>
          </ol>
        </div>
        <div lang="en">
          <h2>How it works</h2>
          <ol>
            <li>
              Sign in with Google. SubTube reads your YouTube subscription list (scope <code>youtube.force-ssl</code>).
            </li>
            <li>Pick which subscribed channels belong in your feed. Your subscriptions are never changed.</li>
            <li>Only when you tap the button, SubTube likes or dislikes a video or saves it to one of your playlists.</li>
            <li>Recent videos from the picked channels appear in a grid and play in the official YouTube embedded player.</li>
          </ol>
        </div>
        <div>
          <h2>데이터 / Data</h2>
          <p>
            구독 목록과 채널 선택은 이 서비스 서버에 사용자별로만 저장되며 다른 곳에 공유하지 않습니다. Google 계정
            설정에서 언제든 접근 권한을 철회할 수 있고, 계정 메뉴의 &lsquo;연결 해제 및 데이터 삭제&rsquo;로 저장된 데이터를
            바로 지울 수 있습니다.
          </p>
          <p lang="en">
            Your subscription list and channel picks are stored only on this service&apos;s server, per user, and are
            never shared or sold. You can revoke access at any time from your Google Account, and &ldquo;Disconnect and delete
            data&rdquo; in the account menu deletes your stored data immediately.
          </p>
        </div>
      </section>

      <footer className="landing-footer">
        <Link href="/privacy">개인정보처리방침 · Privacy Policy</Link>
        <Link href="/terms">이용약관 · Terms of Service</Link>
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">
          YouTube Terms of Service
        </a>
        <span>Contact: hyunsh.cycle@gmail.com</span>
      </footer>
    </main>
  );
}
