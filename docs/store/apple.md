# Apple App Store

## 맥 개발 환경 현황(2026-12-13 확인)

- **Xcode 없음.** `xcodebuild -version` → "tool 'xcodebuild' requires Xcode, but active developer directory '/Library/Developer/CommandLineTools' is a command line tools instance". `/Applications` 에도 Xcode 가 없다.
- 업로드 조건: 2026-04-28 부터 "Apps uploaded to App Store Connect must be built with Xcode 26 or later using an SDK for iOS 26". 2026-09-09 부터 iOS 13 이상 대상. https://developer.apple.com/news/upcoming-requirements/
- iOS 앱 코드는 저장소에 아직 없다. 안드로이드처럼 WKWebView 래퍼를 새로 써야 한다.

## 비용과 계정

https://developer.apple.com/programs/ , https://developer.apple.com/help/account/membership/program-enrollment
- Apple Developer Program **연 US$99**(현지 통화로 청구, 한국 원화 가격은 공식 페이지에 없음). Enterprise($299)는 해당 없음.
- 개인: 실명이 App Store 판매자명으로 표시된다. D-U-N-S 불필요. 가입과 결제를 바로 할 수 있다.
- 조직: 법인명 + D-U-N-S 필요(발급 최대 5영업일 + Apple 반영 2영업일). 개인사업자는 조직으로 가입할 수 없다. https://developer.apple.com/help/account/membership/D-U-N-S
- 수수료 면제는 비영리·교육기관·정부만. https://developer.apple.com/help/account/membership/fee-waivers

## 가이드라인

https://developer.apple.com/app-store/review/guidelines/

### 4.2 최소 기능 — 가장 큰 위험
- "Your app should include features, content, and UI that elevate it beyond a repackaged website."
- 4.2.2 "apps shouldn't primarily be marketing materials, advertisements, web clippings, content aggregators, or a collection of links."
- subtube 는 웹사이트를 감싼 앱이고, 성격도 '콘텐츠 애그리게이터' 에 가깝다. Apple 은 Google 보다 웹 래퍼 거절이 훨씬 잦다.
- 통과 가능성을 높이려면 네이티브 기능이 필요하다: 새 영상 푸시 알림, 위젯(새 영상 수), 공유 확장(YouTube 앱에서 채널 공유 → subtube 에 추가), 네이티브 탭바·설정, 오프라인 화면.
- 4.1 Copycats: "You cannot use another developer's icon, brand, or product name in your app's icon or name, without approval" → 지금 로고는 여기서도 걸린다(youtube-policy.md).

### 4.8 로그인 서비스 — Sign in with Apple 의무 여부
- 서드파티·소셜 로그인만 쓰면 동등한 대안 로그인(이름·이메일만 수집, 이메일 비공개 가능, 동의 없는 광고 추적 없음 — 사실상 Sign in with Apple)을 함께 제공해야 한다.
- 예외: "Your app is a client for a specific third-party service and users are required to sign in to their mail, social media, or other third-party account directly to access their content."
- subtube 의 Google 로그인은 **YouTube 계정의 구독·재생목록에 접근하려는 것**이라 이 예외에 해당한다고 본다. Sign in with Apple 없이 Google 로그인만 둬도 된다.
  심사 메모에 "Google sign-in is required to access the user's own YouTube subscriptions (guideline 4.8 exception: client for a third-party service)" 를 적는다.

### 5.2 지식재산권
- 5.2.1 허가 없는 제3자 상표·저작물 사용 금지.
- 5.2.2 제3자 서비스 사용은 그 약관이 허용해야 하고, 요청하면 근거를 내야 한다. → YouTube API 서비스 약관 준수, API 프로젝트·OAuth 검증 화면을 준비.
- 5.2.3 "save, convert, or download media from third-party sources (such as Apple Music, YouTube, ...)" 금지. subtube 는 다운로드가 없다. 공식 임베드만 쓴다는 점을 심사 메모에 쓴다.
- YouTube 와 닮은 아이콘·화면은 5.2.1·4.1 거절 사유가 된다.

### 기타
- 5.1.1(v): 앱에서 계정을 만들 수 있으면 앱 안에서 계정 삭제를 제공해야 한다. subtube 는 '연결 해제 및 데이터 삭제' 가 있다.
- 2.5.4: 백그라운드 서비스는 목적대로만(오디오 재생 등). YouTube 정책상 백그라운드 재생을 하면 안 되므로 Background Modes 의 audio 를 켜지 않는다.
- 2.5.6: 웹을 보여 주는 앱은 WebKit 을 써야 한다(WKWebView).

## WKWebView 에서 YouTube 임베드 재생과 PIP

- 인라인 재생: `WKWebViewConfiguration.allowsInlineMediaPlayback = true`(iPhone 기본값 false) + 임베드에 `playsinline=1`. 이렇게 하면 iPhone 에서도 전체 화면으로 튀지 않고 인라인 재생된다.
  https://developer.apple.com/documentation/webkit/wkwebviewconfiguration/allowsinlinemediaplayback
- PIP: `allowsPictureInPictureMediaPlayback`(기본 true) 와 앱의 오디오 세션(AVAudioSession playback) 설정이 필요하다. 전체 화면에서 PIP 버튼으로 들어가는 것은 된다는 보고가 많다.
  **홈으로 나갈 때 인라인 재생에서 자동 PIP** 는 WKWebView 가 공식 지원하지 않고, `webkitSetPresentationMode('picture-in-picture')` 를 페이지가 숨겨질 때 부르는 우회가 개발자 포럼에 있다. 그런데 YouTube 임베드는 cross-origin iframe 이라 부모 페이지가 그 안의 `<video>` 를 직접 부를 수 없다. 실기기 확인이 필요하다.
  https://developer.apple.com/forums/thread/819235 , https://developer.apple.com/forums/thread/756472
- 판단: 인라인 재생은 된다. 안드로이드 같은 '홈으로 나가면 자동 PIP' 는 보장되지 않는다. 그리고 PIP 를 위해 Background Modes(audio)를 켜면 YouTube 백그라운드 재생 금지와 충돌할 수 있어, iOS 에서는 PIP 를 빼는 편이 안전하다.

## TestFlight

https://developer.apple.com/testflight/
- 내부 테스터: 개발 팀 구성원 최대 100명, 심사 없음.
- 외부 테스터: 최대 10,000명, 첫 빌드는 TestFlight 용 앱 심사(Beta App Review) 통과 필요. 베타 앱 설명·심사 정보 필수.
- 테스터당 기기 30대, 빌드 100개 공유. 빌드는 업로드 후 90일 뒤 만료된다(App Store Connect 도움말 기준).
- 테스트 대가로 보상을 줄 수 없다(가이드라인 2.2).

## 오너가 할 일

1. Mac App Store 에서 Xcode 26 이상 설치(수십 GB).
2. Apple Developer Program 개인 가입(연 $99), 2단계 인증된 Apple Account.
3. iOS 래퍼 작성: WKWebView + 인라인 재생 + ASWebAuthenticationSession 으로 Google 로그인(안드로이드의 Custom Tab 대응. 서버 `intent://` 리디렉트를 iOS 용 custom scheme 으로 바꾸는 작업 필요) + 4.2 대응 네이티브 기능.
4. App Store Connect 에 앱 등록, 개인정보 '영양 성분표'(데이터 보안 답안과 같은 내용), 연령 등급, 심사용 Google 계정.
5. TestFlight 내부 테스트 → 심사 제출.
