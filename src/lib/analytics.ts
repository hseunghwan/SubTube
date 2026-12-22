/*
 * Google Analytics 4 (서버·클라이언트 공용 설정과 이벤트 이름).
 *
 * 태그는 루트 레이아웃이 <head> 에 넣는다(analyticsHead). 클라이언트 라우트 이동의 page_view 는 GA 데이터 스트림의
 * 향상된 측정("브라우저 기록 이벤트 기반 페이지 변경")이 센다. 여기서 page_view 를 따로 보내면 두 번 세므로 보내지 않는다
 * (cycle1223 저장소 lib/analytics.ts 와 같은 방식). 쿠키 도메인은 기본값(auto)이라 cycle1223.com 과
 * subtube.cycle1223.com 이 같은 _ga 쿠키를 써서 블로그에서 넘어온 방문자를 이어서 본다.
 *
 * 보내는 값은 고정된 이름과 개수뿐이다. 이메일·이름·Google 계정 ID·채널 이름·영상 제목/ID·검색어·토큰은 보내지 않는다.
 */

/** 공개 값(모든 페이지 HTML 에 들어간다). 빌드 때 NEXT_PUBLIC_GA_ID 로 넣는다. */
export const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? "";

/** `next dev`·테스트에서는 끈다. */
export function analyticsEnabled(): boolean {
  return process.env.NODE_ENV === "production" && /^G-[A-Z0-9]+$/.test(GA_ID);
}

/** 계정마다 한 번만 보내는 이벤트. 보냈다는 표시는 사용자 파일(StoreData.milestones)에 둔다. */
export const MILESTONES = ["first_channel_selected", "first_video_play"] as const;
export type Milestone = (typeof MILESTONES)[number];

/** OAuth 콜백이 클라이언트에 넘기는 일회용 표시(sign_up | login). 값 외에는 아무것도 담지 않는다. */
export const AUTH_EVENT_COOKIE = "st_ga_auth";

/** 로그인 라우트가 랜딩 URL 의 utm_* 를 콜백까지 들고 가는 쿠키(pickUtm 결과). */
export const UTM_COOKIE = "oauth_utm";

export type PlaySurface = "feed_autoplay" | "watch" | "mini_player" | "pip";

/** 안드로이드 앱 WebView 가 user agent 끝에 붙이는 표시(android/ MainActivity.kt). */
export const ANDROID_UA_MARKER = "SubtubeAndroid/";

/**
 * <head> 에 넣는 초기화 스크립트. 사용자 속성 app_surface 를 먼저 정해서 첫 page_view 부터 붙인다.
 * 동기 스크립트라 React 효과(이벤트 전송)보다 먼저 gtag 가 생긴다. gtag.js 자체는 async 로 받는다.
 */
export function gtagInit(): string {
  return [
    "window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}",
    // 광고 개인 최적화에는 쓰지 않는다(개인정보처리방침 5절). GA 콘솔의 지역 설정과 상관없이 여기서 끈다.
    // gtag.js 는 "js" 명령을 처리하면서 첫 page_view 를 보내므로 "set" 은 모두 그 앞에 둔다. "config" 의 인자로 주면 듣지 않는다
    // (2026-12-22 확인. 꺼지면 collect 요청에 npa=1 이 붙는다).
    'gtag("set","allow_ad_personalization_signals",false);(function(){',
    `var s=navigator.userAgent.indexOf(${JSON.stringify(ANDROID_UA_MARKER)})>=0?"android_app":`,
    `(matchMedia("(display-mode: standalone)").matches||navigator.standalone===true)?"pwa":"browser";`,
    'gtag("set","user_properties",{app_surface:s})})();',
    // 예전 검색 주소(/?q=)로 들어오면 첫 page_view 전에 검색어를 주소에서 빼서 탭 저장소로 옮긴다(DataProvider 가 읽는다).
    'try{var u=new URL(location.href),q=u.searchParams.get("q");if(q!==null){sessionStorage.setItem("q",q);' +
      'u.searchParams.delete("q");history.replaceState(history.state,"",u)}}catch(e){}',
    `gtag("js",new Date());gtag("config",${JSON.stringify(GA_ID)});`,
  ].join("");
}

export const gtagSrc = () => `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;

/** 랜딩 URL 의 utm_* 중 OAuth 왕복 뒤에도 붙여 둘 것. 값은 짧은 문자열만 받는다. */
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id"];

export function pickUtm(params: URLSearchParams): string {
  const out = new URLSearchParams();
  for (const k of UTM_KEYS) {
    const v = params.get(k);
    if (v && v.length <= 100 && !/[\u0000-\u001f]/.test(v)) out.set(k, v);
  }
  return out.toString();
}

/**
 * 계정당 한 번만 보내는 이벤트를 지금 보내도 되는지 정하고 표시한다(updateStore 안에서 사용자 파일에 대고 부른다).
 * milestones 가 없는 파일은 분석을 넣기 전에 만든 계정이므로 모두 보낸 것으로 표시하고 보내지 않는다.
 */
export function claimMilestone(d: { milestones?: Milestone[] }, name: Milestone): boolean {
  if (!d.milestones) {
    d.milestones = [...MILESTONES];
    return false;
  }
  if (d.milestones.includes(name)) return false;
  d.milestones.push(name);
  return true;
}
