# subtube 안드로이드 앱

https://subtube.cycle1223.com 을 WebView 로 감싼 앱. 영상을 보다가 홈으로 나가면 PIP 창으로 이어 재생한다.
웹만으로는 할 수 없다(영상이 YouTube iframe 이라 페이지가 PIP 를 부를 수 없고, Chrome 자동 PIP·Document PiP 는 데스크톱 전용, TWA 도 같은 제약).

| 화면 (모바일 웹 크기로 찍음) | 로그인(Custom Tab) |
| --- | --- |
| ![첫 화면](../docs/screenshots/android-landing.png) | ![로그인](../docs/screenshots/android-login-customtab.png) |

- 패키지 `com.cycle1223.subtube`, minSdk 26(Android 8), targetSdk 36, compileSdk 37
- 코드: `app/src/main/java/com/cycle1223/subtube/` 의 `MainActivity.kt`(화면), `PlaybackWebView.kt`·`PlaybackService.kt`(백그라운드 재생), `ShareInbox.kt`(받은 공유), `SubtubeApp.kt`(오류 보고)
- 런처 아이콘: 흰 배경 + 빨간 판·SUB 의 adaptive icon(`mipmap-anydpi-v26`, monochrome 포함). `node scripts/gen-icons.mjs` 가 만든다.
  `-v26` 을 떼면 APK 에서 `-v21` 로 들어가 런처가 레거시 PNG 를 써서, minSdk 26 이어도 lint ObsoleteSdkInt 를 감수하고 둔다.
- 시작 스플래시(Android 12+, `values-v31/themes.xml`): 앱 바탕 #0F0F0F 위 흰 원에 빨간 판·SUB(`drawable/ic_splash.xml`, 240dp 안 지름 160dp 원).
  지정하지 않으면 adaptive icon 전경만 떠서 흰 바탕이 빠진다. 이것도 `gen-icons.mjs` 가 만든다.

## 동작

- **WebView**: JS, DOM storage, 사용자 제스처 없는 미디어 재생, YouTube iframe 의 서드파티 쿠키. 전체 화면 영상은 `onShowCustomView` 로 띄우고 가로(센서 가로)로 돌린다.
  끝나면 들어가기 전이 세로였으면 세로로 돌린 뒤 1.5초 후 방향 고정을 푼다(바로 풀면 폰을 눕혀 둔 채로는 가로로 남는다).
- **뒤로**: WebView 기록을 따른다. 시청 화면에서 뒤로 가면 웹의 미니 플레이어로 접힌다. 기록이 없으면 앱을 닫는다.
- **외부 링크**: 이 사이트 밖으로 가는 메인 프레임 이동은 브라우저(또는 YouTube 앱)로 연다.
- **PIP**: 페이지가 `{"type":"playback","active","playing"}` 를 보낸다(웹 `src/lib/androidApp.ts`, `SubtubeAndroid` 브리지는 이 사이트 출처의 메인 프레임에만 들어간다).
  재생 중일 때만 홈으로 나가면 PIP 로 들어간다. Android 12+ 는 `setAutoEnterEnabled`, 그 아래는 `onUserLeaveHint`.
  시청 화면과 미니 플레이어 둘 다 해당된다. PIP 에 들어가고 나올 때 앱이 `subtube:pip` 이벤트를 보내고,
  페이지는 `html.pip` 로 플레이어만 창을 꽉 채운다. PIP 창에는 재생/일시정지 버튼(RemoteAction)이 있다.
  PIP 창을 닫으면 영상을 멈춘다.
- **백그라운드·화면 OFF 재생**: 재생 중에는 앱이 가려지거나 화면이 꺼져도 소리가 이어진다. `PlaybackWebView` 가 재생 중(멈춘 뒤 10초까지)
  창 가시성을 VISIBLE 로 전달해서, 페이지가 숨겨지면 영상을 비우는 YouTube 플레이어와 숨겨진 `<video>` 를 멈추는 Chromium 이 둘 다 동작하지 않게 한다.
  플레이어가 떠 있는 동안 `PlaybackService`(mediaPlayback 포그라운드 서비스)가 재생 알림·잠금 화면·헤드셋 버튼을 맡고 프로세스를 지킨다.
  알림·잠금 화면의 제목·채널·길이·위치는 페이지가 `{"type":"media"}` 로 보내고(`src/lib/androidApp.ts`), 썸네일은 영상 ID 로
  `i.ytimg.com` 에서 받는다. 진행 막대로 탐색하면 페이지에 `subtube:cmd` `seek:<초>` 를 보낸다.
  실측과 한계(영상 디코딩이 계속되어 전력을 더 쓴다, YouTube 백그라운드 제한 우회)는 `MEASURE-background-playback.md`.
  PIP 창(폭 약 210 CSS px)이 페이지 최소 폭보다 좁아 WebView 가 축소했다가 돌아오면 약 1.13배 확대된 채 남아서,
  PIP 에서 나오면 `visualViewport.scale` 을 읽어 `zoomBy` 로 1 로 돌린다.

## 공유 받기

YouTube 앱 등에서 영상을 SubTube 로 공유하면(`ACTION_SEND`, `text/plain`) 그 영상의 채널을 피드에 추가한다.

1. 앱은 공유 글을 `ShareInbox` 에 담고, 페이지가 열려 있으면 `subtube:share` 이벤트로 알린다.
2. 페이지가 `{"type":"share-take"}` 를 보내면 앱이 `{"type":"share","id","text"}` 로 답한다. 페이지는 열릴 때마다 한 번 묻는다.
3. 페이지가 영상 ID 를 찾아 `POST /api/channels/share` 로 추가하고(웹 `src/lib/share.ts`), `{"type":"share-done","id"}` 를 보내면 앱이 지운다.
   로그인 전이면 보내지 않으므로, 로그인하고 열리는 페이지가 이어서 처리한다(30분까지).

공유 글은 주소가 아니라 브리지로만 넘긴다. 웹 링크로는 채널을 추가할 수 없다: 인텐트 필터에 `BROWSABLE` 이 없고, 브라우저가 붙이는 이 카테고리가 있으면 버린다.
앱이 다시 만들어지거나 최근 앱 목록에서 열릴 때 오는 예전 인텐트도 처리하지 않는다.

## 로그인

Google 은 WebView 안 OAuth 를 막는다(`disallowed_useragent`). 그래서 로그인만 Custom Tab 으로 하고, 세션은 일회용 코드로 넘긴다.
GCP OAuth 클라이언트 설정(리디렉션 URI)은 바꾸지 않았다. 웹 로그인과 같은 `/api/auth/callback` 을 쓴다.

1. 앱이 웹의 로그인 링크(`/api/auth/login`) 이동을 가로챈다. verifier(무작위 32바이트)를 만들어 저장하고,
   `challenge = base64url(sha256(verifier))` 로 Custom Tab 에서 `/api/auth/login?app=<challenge>` 를 연다.
2. 서버는 평소처럼 `oauth_state` 쿠키를 두고, challenge 를 `oauth_app` 쿠키(10분)에 둔 뒤 Google 로 보낸다.
3. 콜백은 state 를 확인하고 토큰을 저장한다. `oauth_app` 쿠키가 있으면 브라우저에는 세션을 주지 않고,
   일회용 코드(32바이트, 2분, 서버 메모리)를 만들어 `intent://auth?code=…#Intent;scheme=subtube;package=com.cycle1223.subtube;end` 로 보낸다.
   실패도 같은 길로 `?error=…` 를 보낸다.
4. 앱은 자기가 시작한 로그인(저장된 verifier, 10분 안)일 때만 코드를 쓴다. WebView 로 `/api/auth/app-exchange` 를 열면서
   코드와 verifier 를 `X-Subtube-Code`, `X-Subtube-Verifier` 헤더로 보낸다.
5. 서버는 코드를 지우고(맞든 틀리든 한 번만), `sha256(verifier)` 가 challenge 와 같으면 WebView 에 세션 쿠키를 준다.
6. 로그인 탭을 결과 없이 닫고 돌아오면 "로그인이 완료되지 않았어요. 다시 시도해 주세요" 안내를 띄우고 verifier 를 지운다.

코드를 다른 앱이 가로채도 verifier 가 없으면 쓸 수 없다(PKCE 와 같은 원리). 헤더로만 받으므로 다른 사이트가 폼·링크로
남의 계정 로그인을 밀어 넣을 수 없고, 코드가 URL·로그에 남지 않는다. 웹 쪽 코드는 `src/lib/appLogin.ts`.

## 빌드

필요한 것: JDK 21(17 이상), Android SDK `platforms;android-37.0`, `build-tools;36.0.0`, `platform-tools`. Gradle 은 wrapper(9.9.4)가 받는다.

```bash
cd android
echo "sdk.dir=$HOME/Library/Android/sdk" > local.properties   # Windows: sdk.dir=C\:\\Users\\<me>\\AppData\\Local\\Android\\Sdk
./gradlew assembleDebug      # app/build/outputs/apk/debug/app-debug.apk (debug 키 서명, chrome://inspect 가능)
./gradlew assembleRelease    # app/build/outputs/apk/release/app-release.apk
```

release 서명 정보는 저장소 밖 `~/.subtube-android/keystore.properties` 에서 읽는다(`SUBTUBE_KEYSTORE_PROPS` 로 경로를 바꿀 수 있다).
없으면 서명되지 않은 release APK 가 나온다.

```properties
storeFile=/Users/<me>/.subtube-android/release.jks
storePassword=…
keyAlias=subtube
keyPassword=…
```

키스토어를 잃어버리면 같은 앱으로 업데이트할 수 없다. 따로 백업해 둔다.

### 오류 보고(Sentry)

release 빌드는 비정상 종료·ANR 을 Sentry 프로젝트 `cycle1223/subtube-android` 로 보낸다(`SubtubeApp.kt`). debug 빌드는 보내지 않는다.
스크린샷·뷰 계층·Session Replay·성능 추적·IP 등 기본 PII 는 끄고, 메시지와 breadcrumb 에서 이메일·토큰·로그인 코드를 지운다.
SDK 가 설치마다 만드는 설치 ID(`contexts.device.id`)도 1.0.4 다음 버전부터 보내기 전에 지운다. 보내는 내용은 `./gradlew :app:testDebugUnitTest`
(`SentryEventTest`)로 확인한다.

- DSN: `SUBTUBE_SENTRY_DSN` 또는 `~/.subtube-sentry/android.dsn`. 없으면 Sentry 를 켜지 않는다(포크 빌드는 기본으로 꺼짐).
- 토큰: `SENTRY_AUTH_TOKEN` 또는 `~/.subtube-sentry/org-auth-token`. 있으면 release 빌드 때 ProGuard 매핑을 올려 스택 트레이스를 읽을 수 있게 한다.

## 설치

- 폰: APK 파일을 폰으로 옮겨(메일, 드라이브, USB) 파일 앱에서 열고, '출처를 알 수 없는 앱 설치'를 허용한다.
  또는 USB 디버깅을 켜고 `adb install -r app-release.apk`.
- debug 와 release 는 서명이 달라서 서로 덮어쓸 수 없다. 바꿔 설치하려면 먼저 `adb uninstall com.cycle1223.subtube`.

## 에뮬레이터

```bash
sdkmanager "emulator" "system-images;android-36;google_apis_playstore;arm64-v8a"   # x86_64 PC 는 ...;x86_64
avdmanager create avd -n subtube36 -k "system-images;android-36;google_apis_playstore;arm64-v8a" -d pixel_7
emulator -avd subtube36
```

Play Store 이미지에는 Chrome 이 있어 Custom Tab 로그인을 확인할 수 있다.
