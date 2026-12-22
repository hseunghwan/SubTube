# YouTube API 서비스 정책과 스토어 배포

근거 문서
- 개발자 정책: https://developers.google.com/youtube/terms/developer-policies
- 브랜딩 가이드라인: https://developers.google.com/youtube/terms/branding-guidelines
- 필수 최소 기능(임베드 플레이어): https://developers.google.com/youtube/terms/required-minimum-functionality
- API 서비스 약관: https://developers.google.com/youtube/terms/api-services-terms-of-service

## 스토어 배포 앱이 지켜야 할 것

### 브랜딩
- 앱 이름에 "YouTube" 나 그 약어·변형을 쓰지 않는다: "You must never use the YouTube name or any abbreviation, acronym, or variant of the word YouTube" (예: "YouTube for Kids").
- 설명에서 "YouTube 용", "YouTube 와 함께 동작" 이라고 말하는 것은 된다: "you may reference the fact that your app is for YouTube or works with YouTube."
- 앱 이름·설명 옆에 YouTube 로고를 붙이지 않는다: "you must never use YouTube branding images in conjunction with the overall name or description of your application."
- **YouTube 와 헷갈리는 마크·로고·디자인 금지**: "Do not adopt marks, logos, slogans, or designs that are confusingly similar to the YouTube trademarks"
  "or that imitate YouTube's trade dress, including the look and feel of YouTube web design properties."
  같은 목록에 "distinctive color combinations, typography, graphic designs, product icons, or imagery associated with YouTube".
- YouTube 로고를 앱 안에 쓰면 YouTube 콘텐츠로 이어져야 한다. "developed with YouTube" 배지는 YouTube 기능을 빼면 쓸모없어지는 앱용.
- 제휴·후원·보증을 암시하지 않는다(약관 13조).

### 임베드 플레이어(필수 최소 기능)
- 뷰포트 200×200px 이상.
- 플레이어 위에 오버레이·프레임 등 어떤 요소도 올리지 않는다.
- API 문서에 없는 방식으로 플레이어를 바꾸지 않는다. 플레이어 안 링크를 가리거나 막지 않는다.
- 자동 재생은 플레이어가 화면에 보이고 절반 넘게 보일 때만, 동시에 하나만.
- **광고를 막거나 바꾸지 않는다**(정책 III.I.5).
- **백그라운드 플레이어로 재생하지 않는다**(III.I.9). 오디오·영상 분리 금지(III.I.7). PIP 는 명시돼 있지 않다.
- WebView 앱은 HTTP Referer 로 자기를 밝혀야 한다. SubTube 는 원격 사이트(https://subtube.cycle1223.com)를 그대로 여니 Referer 가 사이트 주소로 간다. 문제없음.

### 사용자 데이터
- 기능을 쓰기 전에 개인정보처리방침에 동의하게 하고, 방침은 늘 쉽게 볼 수 있어야 한다. Google 개인정보처리방침 링크, 권한 철회 방법(https://security.google.com/settings/security/permissions), 연락 방법 포함.
- YouTube 서비스 약관 링크를 보여 주고 "이용하면 YouTube 약관에 동의하는 것" 이라고 알린다(III.A.1).
- 사용자가 연결을 끊으면 토큰을 즉시 철회하고 데이터는 7일 안에 지운다. 그 밖의 저장 데이터는 30일 넘게 갱신 없이 두지 않는다.
- 쓰는 스코프만 요청한다(III.D.2.1.2).
- API 클라이언트 하나에 API 프로젝트 하나(III.D.1.3). 웹과 안드로이드 래퍼가 같은 서버·같은 OAuth 클라이언트를 쓰므로 같은 클라이언트로 본다.
- 모바일 앱은 원격 업데이트가 가능해야 한다(III.B.1). WebView 래퍼는 사이트를 고치면 바로 반영되니 충족.

SubTube 현황: 개인정보처리방침(`/privacy`)에 YouTube 약관·Google 방침 링크, 스코프별 용도, 저장 항목, 앱 안 '연결 해제 및 데이터 삭제'(토큰 철회 + 사용자 파일 바로 삭제, 백업 사본은 최대 6일)가 있다.

삭제 기한과 실제로 남는 최대 기간(서버가 켜져 있고 Google 에 닿을 때):

| 경우 | 정책 | 계정 파일 | 요청 기록의 사용자 표시 | 마지막 백업 사본 |
| --- | --- | --- | --- | --- |
| 앱에서 연결 해제 | 7일(III.D.2, III.E.4.g) | 바로 | 바로 시작(실패하면 6시간마다 다시) | 5일 16분 |
| 이메일 삭제 요청 | 7일(III.E.4.g) | 운영자가 `subtube-delete-account` 를 실행한 때 | 서버가 다시 뜰 때(스크립트가 재시작) | 실행한 때부터 5일 16분. 그래서 받은 날 처리한다 |
| Google 에서 권한 철회 | 토큰 유효성을 주기적으로 확인하고, 갱신할 수 없는 사용자는 30일(III.D.2). SubTube 는 스스로 7일로 맞춘다 | 3일 14시간 | 계정 파일과 같이 | 5일 14시간 |

- 권한 철회 확인: 12시간마다 토큰을 갱신해 본다(`src/lib/accountSweep.ts`). `400 invalid_grant` 만 거절로 치고 `authLostAt` 을 적은 뒤
  3일 기다린다. 기한이 지나면 한 번 더 확인하고, 또 거절될 때만 지운다. 네트워크 오류, 5xx, 다른 오류 코드로는 지우지 않는다.
- 유예를 두는 까닭: `invalid_grant` 는 철회 말고도 6개월 미사용, 계정당 토큰 수 한도, 기간제 접근 만료 등으로 나온다
  ([Refresh token expiration](https://developers.google.com/identity/protocols/oauth2#expiration)). 그 안에 다시 로그인하면 이어 쓴다.
- 거절된 계정은 그때부터 백업에 넣지 않으므로 유예가 끝나기 전에 백업 사본도 줄어든다.
- 요청 기록의 해시 표시: 정책은 "any user data you have stored related to that user" 를 지우라고 하고 해시나 로그를 따로 빼 주지 않는다.
  삭제 대상으로 보고 표시만 지운다(해석이며, 정책에 로그를 직접 다룬 문장은 없다).
구독 목록 캐시(`channels.fetchedAt`)가 30일 넘게 갱신되지 않고 남는 경우가 있는지는 확인해 둘 것.

### 감사(audit)
- 기본 할당량은 프로젝트당 하루 10,000 단위. 늘리려면 **API Compliance Audit** 를 거친다(III.D.3). 사용 목적이 바뀌면 다시 감사.
- YouTube 는 언제든 API 클라이언트를 검사·감사할 수 있다(약관 6조). 공개 서비스로 열었고 스토어에 올리면 감사 대상이 되기 쉽다. 감사에서도 브랜딩을 본다.

## 지금 로고와 화면 판단

**결론: 지금 로고는 정책에 걸린다고 본다. 스토어에 내기 전에 바꿔야 한다.**

근거
1. `public/icons/logo-mark.svg` 의 빨간 판은 YouTube 아이콘의 판 path(29:20) 그대로이고, 색은 YouTube 로고 빨강 #FF0033 이다(docs/design-notes.md 가 그렇게 적고 있다).
   이는 브랜딩 가이드라인의 "confusingly similar ... designs", "product icons", "distinctive color combinations ... associated with YouTube" 에 해당한다.
   SUB 글자를 얹어도 판 모양+색이 YouTube 아이콘의 식별 요소 전부라서 혼동 가능성이 줄지 않는다. 홈 화면에서 YouTube 아이콘 옆에 두면 거의 같다.
2. Google Play 사칭 정책(https://support.google.com/googleplay/android-developer/answer/9888374): "App titles and icons that are so similar to those of existing products or services that users may be misled",
   "icons and titles are falsely implying a relationship with another company". 아이콘은 Play 자동·수동 심사가 가장 먼저 보는 것이다.
3. Apple 가이드라인 4.1: "You cannot use another developer's icon, brand, or product name in your app's icon or name, without approval from the developer."
4. 화면이 youtube.com 데스크톱 레이아웃을 측정해 재현했다(docs/design-notes.md, docs/compare). "imitate YouTube's trade dress, including the look and feel of YouTube web design properties" 에 걸릴 수 있다.
   스크린샷이 YouTube 와 똑같아 보이면 Play·Apple 심사자도 사칭으로 볼 수 있다.
5. 이름 "SubTube": YouTube 이름 자체는 아니어서 단독으로는 위험이 낮다. 하지만 "-tube" 접미사 + YouTube 모양 아이콘 + YouTube 화면이 겹치면 "variant of the word YouTube" 로 읽힐 여지가 커진다.

권장 조치
- 아이콘: 판(둥근 사각형+재생 버튼 연상) 모양과 #FF0033 을 버린다. 예) 다른 색(청록·남색 등) 바탕에 'S' 나 구독 목록·필터를 뜻하는 기호.
  `scripts/gen-icons.mjs` 는 `logo-mark.svg` 를 읽으므로 이 파일만 바꾸면 웹·안드로이드 아이콘과 스토어 512 가 다시 나온다.
- 대표색(theme_color #ff0033, 버튼 빨강)을 다른 색으로.
- 화면: YouTube 와 픽셀 단위로 같게 만든 부분(헤더 로고 위치, 칩, 색)을 줄여 고유한 모양을 갖는다. 적어도 스토어 스크린샷은 YouTube 와 구별돼야 한다.
- 이름: 유지한다면 설명에 "YouTube 의 공식 앱이 아님" 을 쓴다. 바꾼다면 'tube' 가 없는 이름(예: "구독피드", "Picked", "SubPick") 을 검토.
- 설명 문구: "YouTube 구독 채널을 골라 보는 앱(비공식)" 처럼 YouTube 는 *대상*으로만 언급하고, 스토어 등록정보에 YouTube 로고를 넣지 않는다.

## PIP 판단

- PIP 창은 화면에 보이는 플레이어라 "background player" 금지(III.I.9)와는 다르다. SubTube 는 PIP 를 닫거나 앱이 그냥 백그라운드로 가면 영상을 멈춘다. 이 동작은 유지해야 한다.
- 다만 YouTube 는 자기 앱에서 PIP·백그라운드 재생을 지역에 따라 Premium 기능으로 판다. 무료로 PIP 를 주는 서드파티 앱은 "플레이어 기능을 바꾼다"(III.I.6)로 볼 여지가 있다.
  플레이어 자체는 건드리지 않고 OS 창 크기만 바꾸는 것이라 위반으로 보기는 어렵지만, 감사나 신고가 오면 문제 될 수 있는 회색지대다.
- 스토어 등록정보에 "백그라운드 재생", "광고 없이" 같은 말을 쓰지 않는다. PIP 도 앞세워 홍보하지 않는 편이 안전하다.
