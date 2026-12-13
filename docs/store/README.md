# subtube 스토어 등록 준비

조사 기준일 2026-12-13. 계정 생성·결제·제출은 하지 않았다. 근거 링크는 스토어별 문서에 있다.

| 문서 | 내용 |
| --- | --- |
| [youtube-policy.md](youtube-policy.md) | YouTube API 서비스 약관·개발자 정책·브랜딩 가이드라인, **지금 로고와 화면이 걸리는지 판단** |
| [google-play.md](google-play.md) | 계정·테스트 의무·AAB·대상 API·정책·거절 위험, 등록정보·데이터 보안·콘텐츠 등급 초안 |
| [toss.md](toss.md) | 토스 앱스토어 = 앱인토스(미니앱). 입점 조건과 subtube 가 안 되는 이유 |
| [apple.md](apple.md) | Apple Developer Program, 가이드라인 4.2·4.8·5.2, WKWebView 재생·PIP, TestFlight, Xcode 현황 |
| [assets.md](assets.md) | 그래픽 자산 규격과 만든 것·남은 것 |
| [play-listing.md](play-listing.md) | **Google Play 에 옮겨 적는 최종 값**, 진행 상태, 출시 노트 |

## 결론 먼저

1. **로고를 바꾸기 전에는 어느 스토어에도 내지 않는다.** 빨간 판은 YouTube 아이콘 path 를 그대로 쓰고 색도 YouTube 빨강(#FF0033)이다.
   YouTube 브랜딩 가이드라인("confusingly similar", "product icons", "distinctive color combinations"),
   Google Play 사칭 정책("icons ... so similar ... that users may be misled"), Apple 4.1("another developer's icon")에 정면으로 걸린다.
   화면도 youtube.com 레이아웃을 측정해 재현했다(docs/design-notes.md). YouTube 가이드라인은 "look and feel of YouTube web design properties" 모방도 금지한다.
   자세한 판단은 [youtube-policy.md](youtube-policy.md#지금-로고와-화면-판단).
2. **토스(앱인토스)는 지금 구조로는 불가.** 앱인토스는 토스 앱 안 미니앱 플랫폼이고 일반 앱을 올리는 '토스 앱스토어'는 따로 없다.
   미니앱 안 로그인은 토스 로그인만 허용(Google 로그인 금지)이라, Google OAuth 가 없으면 성립하지 않는 subtube 와 맞지 않는다.
3. **Google Play 가 첫 번째.** 안드로이드 앱이 이미 있고 AAB 도 빌드했다. 다만 신규 개인 계정은 12명·14일 비공개 테스트를 거쳐야 프로덕션을 신청할 수 있다.
4. **App Store 는 마지막.** iOS 앱이 아직 없고(맥에 Xcode 없음), 웹 래퍼는 4.2 거절 위험이 가장 크다.

## 추천 순서

1. 로고·아이콘을 YouTube 와 닮지 않은 것으로 바꾸고(판 모양·#FF0033 버리기), 화면의 YouTube 트레이드 드레스를 줄인다. 이름도 다시 생각해 본다(youtube-policy.md).
2. Google OAuth 앱 심사(진행 중)를 끝낸다. 스토어 심사자는 실제 Google 계정으로 로그인해 봐야 하므로, 미검증 상태면 경고 화면·100명 한도에 걸린다.
3. YouTube API 할당량이 공개 서비스에 모자라면 API Compliance Audit 를 신청한다(감사에서도 브랜딩을 본다).
4. Google Play 개발자 계정(개인) 개설 → 비공개 테스트 12명 14일 → 프로덕션 신청.
5. (선택) Apple Developer Program 가입, Xcode 설치, iOS 래퍼를 네이티브 기능과 함께 만든 뒤 TestFlight → 심사.
6. 토스: 구조를 바꾸지 않는 한 보류. 바꾼다면 토스 로그인 + 공개 RSS 기반 기능만으로 가능한지 앱인토스 사전 상담.

## 스토어별 오너가 할 일

| | Google Play | 토스(앱인토스) | Apple App Store |
| --- | --- | --- | --- |
| 계정 | Play Console 개인 계정(만 18세 이상) | 앱인토스 콘솔(만 19세 이상, 본인 명의 토스 앱) | Apple Developer Program 개인 |
| 비용 | US$25 1회 | 가입 비용 안내 없음(무료로 소개) | US$99/년 |
| 신원 확인 | 정부 신분증, 실기기(Play Console 앱) 확인, **한국 개인 개발자는 전화번호 필수** | 토스 본인 인증 | Apple Account 2단계 인증, 실명이 판매자명으로 공개 |
| 사업자 | 불필요(조직 계정이면 D-U-N-S 필요, 최대 30일) | 출시는 불필요. 토스 로그인·결제·정산에는 사업자 필요 | 불필요(조직이면 D-U-N-S) |
| 추가 의무 | 비공개 테스트 12명 × 14일, 프로덕션 신청서, 심사용 Google 계정 | Google 로그인 제거가 전제라 사실상 재설계 | Mac + Xcode 26 이상, iOS 앱 새로 작성 |

## 준비물 경로

| 무엇 | 경로 |
| --- | --- |
| 서명된 AAB(versionCode 2, 1.0.1, targetSdk 36) | `android/app/build/outputs/bundle/release/app-release.aab` (gitignore), 백업 `~/.subtube-android/release/subtube-1.0.1-vc2.aab` |
| 업로드 키 인증서 SHA-256 | `F2:A0:54:1A:51:9C:FD:84:B8:FE:0E:83:35:B3:5D:BD:48:B9:58:AB:5E:43:16:C9:E3:AE:16:69:05:0B:1A:40` (CN=subtube, O=cycle1223, C=KR) |
| AAB SHA-256 | `9c0d070874469356ca157e9d207adc8e85ef5806b3f402aada2a93be7f50b7a9` (vc2) |
| 휴대전화 스크린샷 1080×2400 | `docs/store/assets/screenshots/` |
| 등록정보·데이터 보안·콘텐츠 등급 초안 | [google-play.md](google-play.md) |
| 피처 그래픽 초안 1024×500 | `docs/store/assets/feature-graphic-1024x500.png` (`node scripts/gen-store-graphics.mjs`) |
| 아이콘 512 | `android/store/play-store-512.png` (오너가 지금 로고로 신청하기로 결정, 2026-12-14) |

AAB 는 Play App Signing 을 전제로 한다. 지금 `release.jks` 는 **업로드 키**가 되고, 앱 서명 키는 Google 이 만든다.
업로드 키는 잃어버려도 Google 이 재설정해 준다. 로고를 바꾸면 `node scripts/gen-icons.mjs` 후 AAB 를 다시 빌드한다.

```bash
cd android
export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home   # 맥에 기본 java 가 없다
./gradlew bundleRelease
```
