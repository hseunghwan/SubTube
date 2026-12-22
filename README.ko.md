<p align="center">
  <a href="https://subtube.cycle1223.com">
    <img src="public/icons/logo-mark.svg" alt="SubTube 로고" width="120">
  </a>
</p>

<h1 align="center">SubTube</h1>

<p align="center">
  <b>고른 채널만 보여 주는 YouTube 구독 피드.</b><br>
  구독은 그대로, 잡음은 빼고, 새 계정은 필요 없습니다.<br>
  오픈소스(Apache 2.0)이고 직접 설치할 수 있습니다.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-blue" alt="License: Apache 2.0"></a>
  <a href="https://github.com/hseunghwan/subtube/stargazers"><img src="https://img.shields.io/github/stars/hseunghwan/subtube?style=flat" alt="GitHub stars"></a>
</p>

<p align="center">
  <a href="https://subtube.cycle1223.com"><b>웹사이트</b></a> ·
  <a href="docs/self-hosting.md"><b>문서</b></a> ·
  <a href="https://subtube.cycle1223.com"><b>라이브 데모</b></a> ·
  <a href="android/README.md"><b>안드로이드 앱</b></a> ·
  <a href="https://github.com/hseunghwan/subtube/issues"><b>이슈</b></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <b>한국어</b> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <img src="docs/screenshots/feed-dark.png" alt="SubTube 피드 (다크 테마)" width="900">
</p>

## 왜 만들었나

YouTube 구독 피드에는 지금까지 구독한 모든 채널이 섞여 나옵니다. 가끔은 정말 배우려고 보는 몇 개 채널만 보고 싶은데,
나머지 구독을 끊거나 그 채널들만 따로 구독할 Google 계정을 새로 만들고 싶지는 않습니다.

SubTube 는 Google 계정으로 로그인해 구독 목록을 가져오고, 피드에 넣을 채널만 체크하게 해 줍니다.
고른 채널의 최신 영상이 익숙한 YouTube 식 그리드로 나오고, 실제 구독은 전혀 바뀌지 않습니다.

화면은 YouTube 웹의 레이아웃(간격, 크기, 색)을 직접 측정해 재현했기 때문에 쓰던 그대로 편합니다.
화면 언어는 기기 언어를 따릅니다: 한국어, 영어, 일본어, 중국어(번체·간체), 포르투갈어(브라질), 스페인어(중남미), 인도네시아어, 독일어, 프랑스어, 베트남어, 태국어. 그 밖의 언어는 영어로 보이고, 메뉴 아래쪽에서 언어를 직접 고를 수 있습니다. 문구는 `src/messages/<언어>.json` 에 있습니다.

## 주요 기능

- **구독 채널 중에서 고르기.** 구독 목록을 가져와(`subscriptions.list mine=true`, 50개씩) 검색, 선택한 것만 보기,
  모두 선택·해제를 할 수 있습니다. 구독하지 않은 채널도 채널 ID, URL, `@handle` 로 직접 추가할 수 있습니다.
- **집중할 수 있는 피드.** 고른 채널의 최신 영상을 시간순으로 썸네일, 제목, 채널, 올린 시간, 길이, 조회수와 함께 보여 줍니다.
  무한 스크롤, 필터 칩, 사이드바에서 채널별 보기, 피드 안 검색, 라이브 표시. 기본인 동영상 탭에는 Shorts 가 섞이지 않고, Shorts 는 따로 탭이 있습니다.
- **YouTube 같은 시청 화면.** `/watch?v=` 페이지에서 공식 임베드 플레이어로 재생하고 설명, 고정 댓글, 다음 영상 목록을 보여 줍니다.
  피드에서 소리 없이 미리 재생하고, 뒤로 가면 미니 플레이어로 이어 재생합니다.
  "YouTube에서 열기" 버튼과 늘 새 탭으로 재생하는 옵션도 있습니다.
- **누를 때만 하는 동작.** 좋아요·싫어요, 내 재생목록에 저장, 나중에 볼 동영상(YouTube 의 '나중에 볼 동영상'은 API 로 추가할 수 없어
  비공개 재생목록을 씀), 공유.
- **어디서나 맞는 화면.** 다크·라이트·기기 테마, 드로어가 있는 모바일 레이아웃, 최근 검색어.
- **설치할 수 있는 PWA.** manifest, 아이콘, 앱 셸과 오프라인 페이지를 캐시하는 service worker.
- **안드로이드 앱.** 사이트를 감싸고, 앱을 나가도 PIP(화면 속 화면)로 계속 재생합니다.
- **목업 모드.** Google 키가 없으면 가상 채널과 영상으로 동작해서 1분 만에 화면을 확인할 수 있습니다.
- **여러 사용자, 개인정보 우선.** 사용자별 데이터 파일, 서명된 세션 쿠키, 로그인 허용 계정 목록, 사용자별 요청 제한,
  한 번에 끝나는 '연결 해제 및 데이터 삭제'.

| 시청 화면 | 채널 선택 | 라이트 테마, 모바일 |
| --- | --- | --- |
| ![시청 화면](docs/screenshots/watch-dark.png) | ![채널 선택](docs/screenshots/channels-dark.png) | ![모바일, 라이트 테마](docs/screenshots/feed-mobile-light.png) |

youtube.com 과 나란히 비교한 화면은 [docs/compare](docs/compare), 측정값은 [docs/design-notes.md](docs/design-notes.md)에 있습니다.

## 빠른 시작 (셀프 호스팅)

**Node.js 20 이상**이 필요합니다.

### 1. 실행

```bash
git clone https://github.com/hseunghwan/subtube.git
cd subtube
npm install
cp .env.example .env.local
npm run dev        # http://localhost:3417
```

Google 키가 비어 있으면 목업 모드로 뜹니다. 주소는 **`http://localhost:3417`** 로 여세요(`127.0.0.1` 이 아니라).
OAuth 리디렉션 URI 와 페이지 호스트가 같아야 로그인 쿠키가 맞습니다. 서버는 `127.0.0.1` 에만 바인딩합니다.

### 2. Google Cloud OAuth 클라이언트 만들기

1. [Google Cloud Console](https://console.cloud.google.com/)에서 프로젝트를 만듭니다.
2. **YouTube Data API v3** 를 사용 설정합니다(API 및 서비스 → 라이브러리).
3. **OAuth 동의 화면**을 설정합니다. 사용자 유형은 외부, 범위 `https://www.googleapis.com/auth/youtube.force-ssl` 를 추가하고,
   본인 Google 계정을 테스트 사용자로 넣습니다.
4. 유형이 **웹 애플리케이션**인 **OAuth 클라이언트 ID** 를 만들고, 리디렉션 URI 로
   `http://localhost:3417/api/auth/callback` 을 넣습니다.

### 3. 설정하고 로그인

```bash
# .env.local
GOOGLE_CLIENT_ID=...apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=...
SUBTUBE_ALLOWED_EMAILS=you@gmail.com   # 누구나 쓰게 하려면 *
```

`npm run dev` 를 다시 시작하고 **Google 로그인**을 누른 뒤 채널을 고르면 됩니다.
배포용 빌드는 `npm run build && npm start` 입니다.

모든 환경 변수, 리버스 프록시 뒤 HTTPS 배포, macOS launchd, 테스트 모드 앱의 7일 토큰 만료, 문제 해결은
**[docs/self-hosting.md](docs/self-hosting.md)**(영어)에 정리했습니다.

## 안드로이드 앱

[`android/`](android/README.md)는 사이트를 WebView 로 감싸고, 웹 페이지만으로는 할 수 없는 것을 더합니다.

- **PIP(화면 속 화면)**: 영상 재생 중에 앱을 나가면 재생/일시정지 버튼이 있는 PIP 창으로 이어 재생합니다.
- **Custom Tab 으로 Google 로그인**: Google 은 WebView 안 OAuth 를 막기 때문에, 로그인은 Custom Tab 에서 하고
  일회용 코드와 PKCE 방식 verifier 로 앱에 넘깁니다.
- 가로 전체 화면 영상, 뒤로 가면 미니 플레이어로 접히는 동작, 외부 링크는 브라우저로 열기.

`./gradlew assembleDebug` 또는 `assembleRelease` 로 빌드합니다. 준비물, 서명, 로그인 흐름은 [android/README.md](android/README.md)에 있습니다.

## 구조

```
브라우저 / PWA / 안드로이드 WebView
        │
        ▼
Node 서버 (src/server, node:http, 127.0.0.1:3417)
  ├─ 페이지: 피드 · /watch · /channels · /privacy · /terms
  └─ /api/*: auth, channels, feed, selection, settings, rating, playlists, watch-later, account …
        │
        ├─ YouTube Data API v3   구독, 채널, 영상, 재생목록, 평가, 댓글
        ├─ YouTube RSS 피드      채널별 최신 업로드 (API 할당량 절약)
        └─ data/users/<id>.json  토큰, 고른 채널, 설정 (사용자마다 파일 하나)
```

피드는 먼저 채널별 RSS 를 읽고, 더 스크롤하면 채널의 업로드 재생목록에서 이어 읽습니다.
동영상 탭은 영상마다 Shorts 인지 확인하지 않고 채널의 일반 영상 재생목록을 읽습니다.

### 기술 스택

| 영역 | 기술 |
| --- | --- |
| 웹 | [Next.js](https://nextjs.org/) 16 (App Router), React 19, TypeScript, 순수 CSS |
| 데이터 | YouTube Data API v3, YouTube RSS ([fast-xml-parser](https://github.com/NaturalIntelligence/fast-xml-parser)) |
| 인증 | Google OAuth 2.0 (`openid email youtube.force-ssl`), HMAC 서명 세션 쿠키 |
| 저장 | 디스크의 JSON 파일, 사용자마다 하나 |
| PWA | 웹 앱 manifest, service worker |
| 안드로이드 | Kotlin, WebView, Custom Tabs, PIP (minSdk 26) |
| 호스팅 (공개 인스턴스) | Oracle Cloud VM + systemd + Cloudflare Tunnel |

### 폴더 구조

```
src/app/          페이지와 API 라우트
src/components/   UI (피드, 시청 화면, 미니 플레이어, 채널 선택 …)
src/lib/          Google OAuth, YouTube API·RSS, 세션, 사용자별 저장소
public/           아이콘, service worker
android/          안드로이드 WebView 앱
deploy/           Linux VM·launchd 배포 스크립트
docs/             셀프 호스팅 가이드, 디자인 메모, 스크린샷
```

## 개인정보

SubTube 는 구독 목록, 고른 채널, 설정을 로그인한 서버에만 사용자별로 저장합니다. 구독은 절대 바꾸지 않습니다.
좋아요·싫어요와 재생목록 저장은 버튼을 누를 때만 합니다. Google 계정에서 언제든 접근 권한을 철회할 수 있고,
'연결 해제 및 데이터 삭제'를 누르면 저장된 파일이 바로 지워집니다.
공개 인스턴스의 [개인정보처리방침](https://subtube.cycle1223.com/privacy)을 참고하세요.

SubTube 는 YouTube 나 Google 과 관계가 없고, 이들이 보증하는 서비스가 아닙니다.

## 기여하기

이슈와 풀 리퀘스트를 환영합니다. 개발 환경은 [CONTRIBUTING.md](CONTRIBUTING.md)를 보세요.
보안 문제는 [SECURITY.md](SECURITY.md)에 적힌 대로 비공개로 알려 주세요.

## 라이선스

SubTube 는 [Apache License 2.0](LICENSE)을 따르는 오픈소스 소프트웨어입니다.
저작권 고지는 [NOTICE](NOTICE)에 있습니다.
