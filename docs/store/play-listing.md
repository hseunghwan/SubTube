# Google Play 등록정보 최종본

2026-12-14 기준. Play Console 에 그대로 옮겨 적는 값만 모았다. 근거와 조사 내용은 [google-play.md](google-play.md).

## 진행 상태

| 단계 | 상태 |
| --- | --- |
| AAB | `~/.subtube-android/release/subtube-1.0.1-vc2.aab` (versionCode 2, versionName 1.0.1, 업로드 키 서명 확인) |
| 개발자 계정 | **없음.** ego-lite hyunsh.cycle 프로필에서 Play Console 을 열면 hyunsh.cycle@gmail.com, hah9298080@gmail.com 둘 다 '개발자 계정 만들기' 화면으로 간다(2026-12-14). 가입·결제·신원 확인은 오너가 한다 |
| 앱 만들기 이후 | 계정이 생기면 아래 값으로 진행 |

## 앱 만들기

| 항목 | 값 |
| --- | --- |
| 앱 이름 | subtube |
| 기본 언어 | 한국어 – ko-KR |
| 앱 또는 게임 | 앱 |
| 무료 또는 유료 | 무료 |
| 선언 | 개발자 프로그램 정책, 미국 수출법 동의 |

## 스토어 등록정보

### 한국어(기본)
- 앱 이름: `subtube`
- 짧은 설명: `구독 채널 중 고른 곳의 새 영상만 모아 보는 피드. 알고리즘 추천 없이.`
- 자세한 설명: [google-play.md §11 자세한 설명 — 한국어](google-play.md#자세한-설명--한국어) 그대로

### English (en-US)
- App name: `subtube`
- Short description: `New videos from only the subscriptions you pick. No recommendations.`
- Full description: [google-play.md §11 Full description — English](google-play.md#자세한-설명--english) 그대로

### 그래픽

| 자산 | 파일 |
| --- | --- |
| 앱 아이콘 512×512 | `android/store/play-store-512.png` (지금 로고 그대로, 오너 결정) |
| 피처 그래픽 1024×500 | `docs/store/assets/feature-graphic-1024x500.png` |
| 휴대전화 스크린샷 1080×2400 | `docs/store/assets/screenshots/1-feed-light.png`, `2-channels.png`, `3-watch.png`, `4-feed-dark.png` |

스크린샷은 subtube.cycle1223.com 을 360×800(DPR 3) 모바일 화면으로 찍었다. 앱은 같은 사이트를 WebView 로 띄우므로 화면이 같다.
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
| 데이터 보안 | [google-play.md §5](google-play.md#데이터-보안-답안-초안) 답안 |
| 계정 삭제 URL | https://subtube.cycle1223.com/privacy (5. 보관 기간과 삭제) |
| 정부 앱 | 아니요 |
| 금융 기능 | 해당 없음 |
| 건강 앱 | 해당 없음 |
| 카테고리 | **동영상 플레이어 및 편집기** |
| 태그 | 동영상, 구독, 피드 |
| 연락처 이메일 | hyunsh.cycle@gmail.com |
| 웹사이트 | https://subtube.cycle1223.com |

카테고리 이유: subtube 가 하는 일은 구독 영상 목록을 보여 주고 공식 임베드 플레이어로 재생하는 것이다. 자체 콘텐츠를 만들지 않으므로 '엔터테인먼트'(콘텐츠·스트리밍 서비스, 게임성 앱이 섞인 범주)보다 '동영상 플레이어 및 편집기'가 기능을 더 정확히 설명하고, 검색하는 사용자 기대(재생 도구)와도 맞는다.

### 앱 액세스 안내문(영문, 심사자용)

```
This app requires Google sign-in. Any Google account that has a YouTube channel/subscriptions can be used; access is not restricted to specific accounts.
1. Open the app and tap "Google 로그인" (Google sign-in). A Chrome Custom Tab opens the Google sign-in page.
2. Sign in with any Google account and allow the YouTube permissions. You return to the app automatically.
3. Open the menu (☰) → "채널 선택" (Pick channels) and check the subscriptions to show in the feed.
4. Tap a video to play it with the official YouTube embedded player. Press Home during playback to continue in picture-in-picture.
To remove all stored data: account menu → "연결 해제 및 데이터 삭제" (Disconnect and delete data).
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
