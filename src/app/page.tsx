import HomeGate from "@/components/HomeGate";

// 정적 파일로 미리 그려 둔다. 로그인 전 소개 페이지(Landing)는 HTML 에 그대로 있어서 검색엔진과 OAuth 심사자가 JS 없이 본다.
// 로그인한 사용자는 서버가 <html data-session="1"> 을 붙여 주므로 소개 페이지를 CSS 로 숨기고 피드를 그린다.
export default function Home() {
  return <HomeGate />;
}
