# Google Play 등록정보 최종본

2026-12-15 기준. Play Console 에 옮겨 적은 값과 진행 상태. 근거와 조사 내용은 [google-play.md](google-play.md).

## 진행 상태

오너 지시로 **모두 저장(임시)까지만** 했다. 검토 제출·출시는 하지 않았다.

| 단계 | 상태 |
| --- | --- |
| 개발자 계정 | 개인 계정, 본인 확인·기기 확인·전화번호 인증 완료. 신규 개인 계정이라 비공개 테스트(12명·14일) 의무 있음 |
| 앱 | `SubTube` (com.cycle1223.subtube), 한국어 기본, 앱, 무료. 자동 보호(설치 프로그램 검사) 기본값 유지 |
| AAB | `~/.subtube-android/release/subtube-1.0.2-vc3.aab` 를 비공개 테스트 - Alpha 버전 `3 (1.0.2)` 로 올려 저장(2 (1.0.1) 은 대체됨). 경고 1개: 네이티브 디버그 기호 미업로드(차단 아님) |
| Play App Signing | Google 생성 앱 서명 키 사용 중. `release.jks` 는 업로드 키 |
| 스토어 등록정보 | 한국어·영어(미국) 저장. 아이콘, 피처 그래픽, 휴대전화 스크린샷 4장(1080×1920) |
| 앱 콘텐츠 | 개인정보처리방침, 로그인 세부정보, 광고 없음, 콘텐츠 등급, 타깃층 18+, 데이터 보안, 광고 ID 없음, 정부 앱 아님, 금융 없음, 건강 없음 저장 |
| 판매자 상태 | 2026-12-15 계정을 **비판매자**로 바꿨다. 앱 수준 판매자 선언은 요구되지 않게 되어 앱 콘텐츠 '주의 필요'가 0개다 |
| 스토어 설정 | 카테고리 동영상 플레이어 및 편집기, 연락처 이메일·웹사이트 |
| 비공개 테스트 트랙 | 국가 대한민국, 테스터 이메일 목록 `subtube testers`(1명), 버전 3 (1.0.2) 저장, 출시 노트 한·영(Sentry 오류 보고 한 줄 추가) |
| 제출 | 게시 개요 > **검토를 위해 변경사항 14개 제출** 버튼이 활성화됨. 누르지 않았다(오너가 누른다) |

## 앱 만들기

| 항목 | 값 |
| --- | --- |
| 앱 이름 | SubTube |
| 기본 언어 | 한국어 – ko-KR |
| 앱 또는 게임 | 앱 |
| 무료 또는 유료 | 무료 |
| 선언 | 개발자 프로그램 정책, 미국 수출법 동의 |

## 스토어 등록정보

### 한국어(기본)
- 앱 이름: `SubTube`
- 짧은 설명: `구독 채널 중 고른 곳의 새 영상만 모아 보는 피드. 알고리즘 추천 없이.`
- 자세한 설명: [google-play.md §11 자세한 설명 — 한국어](google-play.md#자세한-설명--한국어) 그대로

### English (en-US)
- App name: `SubTube`
- Short description: `New videos from only the subscriptions you pick. No recommendations.`
- Full description: [google-play.md §11 Full description — English](google-play.md#자세한-설명--english) 그대로

### 다국어 등록정보와 이미지(12개 언어)

언어별 앱 이름·짧은 설명·자세한 설명은 `store/locales/<언어>.json` 의 `listing`, 이미지는 `npm run store:render` 로 `store/out/play/<언어>/` 에 만든다(타사 썸네일이 들어 있어 저장소에는 넣지 않는다). 만드는 법은 `store/README.md`.
자세한 설명은 개인정보처리방침에 맞춰 "분석·추적 도구를 쓰지 않습니다"를 "광고가 없고 계정 내용은 통계·오류 보고에 담기지 않는다"로 고쳤다.

### 그래픽(이전 초안)

| 자산 | 파일 |
| --- | --- |
| 앱 아이콘 512×512 | `android/store/play-store-512.png` (지금 로고 그대로, 오너 결정) |
| 피처 그래픽 1024×500 | `docs/store/assets/feature-graphic-1024x500.png` |
| 휴대전화 스크린샷 1080×1920 (9:16) | `docs/store/assets/screenshots/1-feed-light.png`, `2-channels.png`, `3-watch.png`, `4-feed-dark.png` |

스크린샷은 subtube.cycle1223.com 을 360×640(DPR 3) 모바일 화면으로 찍었다. Play 가 휴대전화 스크린샷을 16:9·9:16 만 받아서 1080×2400 을 다시 찍었다. 앱은 같은 사이트를 WebView 로 띄우므로 화면이 같다.
계정 버튼의 프로필 사진은 회색 원으로 가렸고, 이메일이 나오는 계정 메뉴는 찍지 않았다. 두 언어 모두 같은 스크린샷을 쓴다(UI 가 한국어).

## 앱 설정

| 항목 | 값 |
| --- | --- |
| 개인정보처리방침 | https://subtube.cycle1223.com/privacy |
| 앱 액세스 | 일부 기능 제한(로그인 필요), 아래 안내문 |
| 광고 | 아니요, 광고 없음 |
| 콘텐츠 등급 | [google-play.md §6](google-play.md#6-콘텐츠-등급iarc) 답변. 제3자 콘텐츠 표시는 '예' |
| 타깃층 | 18세 이상만. 아동 대상 아님 |
| 뉴스 앱 | 아니요 |
| 코로나19 접촉자 추적·상태 앱 | 해당 없음 |
| 데이터 보안 | [google-play.md §5](google-play.md#데이터-보안-최종-답) 답안(아직 제출 전) |
| 계정 삭제 URL | https://subtube.cycle1223.com/privacy (7. 보관 기간과 삭제) |
| 정부 앱 | 아니요 |
| 금융 기능 | 해당 없음 |
| 건강 앱 | 해당 없음 |
| 카테고리 | **동영상 플레이어 및 편집기** |
| 태그 | 동영상, 구독, 피드 |
| 연락처 이메일 | hyunsh.cycle@gmail.com |
| 웹사이트 | https://subtube.cycle1223.com |

카테고리 이유: SubTube 가 하는 일은 구독 영상 목록을 보여 주고 공식 임베드 플레이어로 재생하는 것이다. 자체 콘텐츠를 만들지 않으므로 '엔터테인먼트'(콘텐츠·스트리밍 서비스, 게임성 앱이 섞인 범주)보다 '동영상 플레이어 및 편집기'가 기능을 더 정확히 설명하고, 검색하는 사용자 기대(재생 도구)와도 맞는다.

### 앱 액세스 안내문(영문, 심사자용)

Play Console 의 '로그인 세부정보 > 앱 액세스에 필요한 기타 정보'는 500자 제한이라 줄여서 넣었다. 사용자 이름·비밀번호는 비웠다.
같은 화면에 "검토자는 계정을 만들거나 기존 계정을 사용할 수 없다"는 안내가 있어, 심사에서 테스트 계정을 요구받을 수 있다. 그러면 2단계 인증을 끈 심사용 Google 계정을 오너가 만들어 넣는다.

```
Sign in with Google. Any Google account that uses YouTube works; access is not limited to specific accounts and there is no app-specific password.
1. Tap "Google 로그인", sign in in the Chrome Custom Tab, allow YouTube access; you return to the app.
2. Menu (☰) > "채널 선택" (Pick channels): check subscriptions, or add a channel by @handle.
3. Tap a video to play it; press Home to keep watching in picture-in-picture.
Delete data: account menu > "연결 해제 및 데이터 삭제".
```

## Play App Signing

Google 이 생성·관리하는 앱 서명 키를 쓴다. `~/.subtube-android/release.jks` 는 업로드 키다.
업로드 키 인증서 SHA-256 `F2:A0:54:1A:51:9C:FD:84:B8:FE:0E:83:35:B3:5D:BD:48:B9:58:AB:5E:43:16:C9:E3:AE:16:69:05:0B:1A:40`.
Google OAuth 클라이언트에 Play 앱 서명 키 SHA-1 을 따로 등록할 필요는 없다(앱 로그인은 Custom Tab 에서 웹 OAuth 로 한다).

## 비공개 테스트

- 트랙: 비공개 테스트(Closed testing) – Alpha
- 국가: 대한민국(필요하면 전체)
- 테스터: 이메일 목록 `subtube testers`에 hyunsh.cycle@gmail.com 부터. 12명 이상은 오너에게 받는다.
  방식은 이메일 목록(최대 2000명), Google 그룹(그룹 이메일 하나 등록, 테스터가 그룹 가입), 둘 다 opt-in 링크로 참여한다.
- 프로덕션 신청 가능: 테스터 12명이 opt-in 한 날로부터 연속 14일 뒤.

### 출시 노트

```
<ko-KR>
첫 비공개 테스트 버전입니다.
• 고른 구독 채널의 새 영상만 시간순으로 보여 주는 피드
• 홈으로 나가면 작은 창(PIP)으로 이어 보기, 다시 열면 원래 크기로 복귀
• 전체 화면을 닫으면 세로 화면으로 돌아오기
• 흰 바탕 시작 화면
</ko-KR>
<en-US>
First closed test build.
• A chronological feed of new videos from only the subscriptions you pick
• Keep watching in picture-in-picture when you go home; returns to full size when reopened
• Returns to portrait after leaving full screen
• White splash screen
</en-US>
```

## 남은 위험

- 아이콘·색이 YouTube 와 닮았다(오너가 알고 감수). 거절되면 google-play.md §10 대응.
- Google OAuth 앱이 미검증이면 심사자·테스터가 경고 화면이나 테스트 사용자 한도에 걸린다. 제출 전에 검증 상태를 확인한다.
