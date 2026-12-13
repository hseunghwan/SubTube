# subtube

구독 채널 중 **고른 채널만** YouTube 구독 피드처럼 보여주는 로컬용 사이트. 구독을 끊지 않고, 새 계정도 만들지 않고, 정보 채널만 모아 본다.
화면은 YouTube 웹의 레이아웃·간격·색을 측정해 거의 그대로 재현했다. 로고는 YouTube 아이콘 판 모양(29:20)에 직접 그린 SUB 글자, 대표색은 `#FF0033`. PWA로 설치할 수 있다.

![피드 (다크)](docs/screenshots/feed-dark.png)

| 시청 화면 | 채널 선택 | 라이트 / 모바일 |
| --- | --- | --- |
| ![시청](docs/screenshots/watch-dark.png) | ![채널 선택](docs/screenshots/channels-dark.png) | ![모바일](docs/screenshots/feed-mobile-light.png) |

(스크린샷은 subtube.cycle1223.com 실제 화면, 모바일 화면 아래는 미니 플레이어. 원본 YouTube와 나란히 비교한 화면은 [docs/compare](docs/compare), 측정값은 [docs/design-notes.md](docs/design-notes.md))

## 기능

- Google 로그인(`youtube.readonly`)으로 내 구독 채널 목록을 가져옴 (`subscriptions.list mine=true`, 50개씩 페이지네이션)
- 채널을 체크해서 피드에 넣을 채널 선택. 검색, 선택한 것만 보기, 일괄 선택/해제. 선택은 `data/store.json`에 저장
- 고른 채널의 최신 영상을 시간순 썸네일 그리드로: 썸네일, 제목, 채널명, 올린 시간, 길이, 조회수
- 채널별 필터 칩, 상단 검색창(피드 안 제목/채널 검색), Shorts 숨기기(기본 켬), 라이브 표시
- 왼쪽 가이드에 고른 채널 목록(누르면 그 채널만), 설정 스위치. 넓은 화면은 전체/미니 전환, 좁은 화면은 드로어
- 영상 클릭 → YouTube 시청 화면 같은 `/watch?v=` 페이지에서 `youtube.com/embed` 로 재생, 설명(RSS), 오른쪽에 다음 영상 목록. "YouTube에서 열기" 버튼과, 아예 새 탭으로 재생하는 옵션
- 다크/라이트/기기 테마, 모바일 레이아웃
- PWA: 설치 가능(manifest + 아이콘 + service worker), 오프라인이면 캐시된 앱 셸/오프라인 페이지
- 키가 없으면 목업 모드(가상 채널/영상)로 화면 구조 확인 가능

## 실행

Node.js 20 이상.

```bash
npm install
cp .env.example .env.local   # 키를 채우거나, 비워 두면 목업 모드
npm run dev                  # http://localhost:3417
```

포트 3417, `127.0.0.1`에만 바인딩한다 (혼자 쓰는 용도. 토큰이 서버 파일에 있으므로 외부에 열지 말 것).
배포용 빌드는 `npm run build && npm start`.

**브라우저 주소는 `http://localhost:3417`로 열 것** (`127.0.0.1`이 아니라). OAuth 리디렉션 URI와 호스트가 같아야 로그인 쿠키(state)가 맞는다.

## 안드로이드 앱

`android/` 는 이 사이트를 WebView 로 감싼 앱이다. 영상을 보다 홈으로 나가면 PIP 로 이어 재생하고, 로그인은 Custom Tab 으로 한다.
빌드·설치·로그인 방식은 [android/README.md](android/README.md).

## 공개 배포: https://subtube.cycle1223.com

이 맥 미니에서 상시 실행하고 Cloudflare Tunnel 로 공개한다.

| 구성 | 위치 |
| --- | --- |
| 운영 체크아웃 | `~/workspace/subtube` (main 브랜치) |
| 운영 env | `~/workspace/subtube/.env.production.local` (커밋 금지): `GOOGLE_CLIENT_ID/SECRET`, `SUBTUBE_BASE_URL=https://subtube.cycle1223.com`, `SUBTUBE_ALLOWED_EMAILS`, `SUBTUBE_DATA_DIR` |
| 데이터 | `~/workspace/subtube/data/` (`users/<google-sub>.json`, `.session-secret`), 권한 700/600 |
| 서비스 | LaunchAgent `com.cycle.subtube` (`deploy/com.cycle.subtube.plist` → `~/Library/LaunchAgents/`), `next start -H 127.0.0.1 -p 3417`, KeepAlive |
| 로그 | `~/Library/Logs/subtube.log` |
| 터널 | `~/.cloudflared/config.yml` 의 `subtube.cycle1223.com → http://127.0.0.1:3417` (터널 `cycle1223`, LaunchDaemon `com.cycle1223.tunnel`) |

자주 쓰는 명령:

```bash
# 새 버전 배포 (main 에 합친 뒤)
cd ~/workspace/subtube && ./deploy/deploy.sh
# 재시작 / 중지 / 시작
launchctl kickstart -k gui/$(id -u)/com.cycle.subtube
launchctl bootout gui/$(id -u)/com.cycle.subtube
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.cycle.subtube.plist
# 로그
tail -f ~/Library/Logs/subtube.log
# 터널 설정을 바꾼 뒤: 검증 → 프로세스 종료(KeepAlive 가 바로 다시 띄움)
cloudflared tunnel --config ~/.cloudflared/config.yml ingress validate
pkill -f "cloudflared.*tunnel run cycle1223"
```

보안:
- 이메일 인증된 Google 계정 중 `SUBTUBE_ALLOWED_EMAILS` 에 맞는 계정만 로그인된다. 운영은 `*`(공개 서비스, 누구나)다. 목록 밖 계정은 콜백에서 토큰을 바로 폐기하고 거부한다.
- 공유 YouTube API 할당량을 지키려고 데이터 API 는 사용자별로 5분에 300회까지 받는다(프로세스 메모리, 넘으면 429).
- 세션은 HMAC 서명 쿠키(HttpOnly, SameSite=Lax, Secure, 30일). 모든 데이터 API 는 세션이 있어야 하고, 사용자별 파일만 읽는다. 상태를 바꾸는 요청은 Origin 을 확인한다.
- 로그아웃은 그 기기의 세션만 끝낸다. 계정 메뉴의 '연결 해제 및 데이터 삭제'(`DELETE /api/account`)는 Google 토큰을 철회하고 그 사용자 파일을 지운다.
- 앱은 127.0.0.1 에만 바인딩되어 터널을 통해서만 외부에서 접근된다.

## Google OAuth 설정 (오너가 1회)

1. [Google Cloud Console](https://console.cloud.google.com/)에서 프로젝트를 만든다 (예: `subtube`).
2. **API 및 서비스 → 라이브러리**에서 **YouTube Data API v3**를 검색해 **사용 설정**.
3. **API 및 서비스 → OAuth 동의 화면** (새 콘솔에서는 *Google 인증 플랫폼*):
   - 사용자 유형 **외부**, 앱 이름/지원 이메일만 채우면 된다.
   - **데이터 액세스(범위)**에 `https://www.googleapis.com/auth/youtube.readonly` 추가 (`openid`, `email` 은 기본 범위).
   - **대상(테스트 사용자)**에 YouTube를 쓰는 본인 Google 계정을 추가. 게시 상태는 **테스트**로 둬도 된다.
4. **사용자 인증 정보 → 사용자 인증 정보 만들기 → OAuth 클라이언트 ID**:
   - 애플리케이션 유형 **웹 애플리케이션**
   - **승인된 리디렉션 URI**: `http://localhost:3417/api/auth/callback` (공개 배포면 `https://subtube.cycle1223.com/api/auth/callback` 도 추가)
5. 발급된 클라이언트 ID/보안 비밀번호를 `.env.local`의 `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`에 넣고 `npm run dev`를 재시작.
6. 사이트에서 **Google 로그인** → "Google에서 확인하지 않은 앱" 경고가 나오면 *고급 → (앱 이름)(으)로 이동* → 허용.
7. **채널 선택**에서 채널을 체크하고 **피드**로.

참고:
- 테스트 모드 앱의 리프레시 토큰은 **7일 뒤 만료**된다. 만료되면 자동으로 로그인 화면이 나오니 다시 로그인하면 된다. 불편하면 동의 화면을 *프로덕션*으로 올리면 되지만, `youtube.readonly`는 민감 범위라 검증 전까지 경고 화면은 그대로다(본인만 쓰면 문제없음).
- 시크릿과 토큰은 커밋되지 않는다: `.env*`(예외: `.env.example`)와 `data/`는 `.gitignore`에 있다.
- 다른 포트/주소를 쓰려면 `SUBTUBE_BASE_URL`과 Google 콘솔의 리디렉션 URI를 같이 바꾼다.

## API 쿼터

YouTube Data API 기본 쿼터는 하루 10,000 unit.

| 작업 | 방식 | 비용 |
| --- | --- | --- |
| 구독 목록 | `subscriptions.list` 50개/페이지 | 페이지당 1 (구독 500개면 10). 결과를 저장해 두고 "구독 목록 다시 가져오기"를 누를 때만 다시 호출 |
| 채널별 최신 영상 | 채널 RSS `feeds/videos.xml?channel_id=` (채널당 최근 15개) | 0 (API 아님). 서버 메모리에 10분 캐시 |
| 길이·조회수·라이브 여부 | `videos.list` 50개씩 일괄 | 호출당 1. 피드 최대 300개 → 최대 6. 영상별 1시간 캐시 |

Shorts는 RSS의 링크가 `/shorts/`인지로 구분한다 (추가 호출 없음).

## PWA 설치

- Chrome/Edge: `http://localhost:3417` 을 열고 주소창 오른쪽의 설치 아이콘(또는 메뉴 → 앱 설치). localhost 는 HTTPS 없이도 설치된다.
- Android Chrome / iOS Safari 에서 쓰려면 HTTPS 주소가 필요하다(예: Tailscale `tailscale serve`, Cloudflare Tunnel). 이 경우 `SUBTUBE_BASE_URL` 과 Google 콘솔의 리디렉션 URI 를 그 주소로 바꾼다.
- service worker(`public/sw.js`)는 앱 셸과 정적 파일만 캐시하고 `/api/*` 와 YouTube 리소스는 캐시하지 않는다. 캐시를 갱신하려면 `sw.js` 의 `VERSION` 을 올린다.
- 아이콘 원본은 `public/icons/logo-mark.svg`(빨간 판 + 흰 SUB). `node scripts/gen-icons.mjs` 가 파비콘, PWA 아이콘(maskable·apple-touch-icon 은 흰 바탕), 안드로이드 런처 아이콘까지 만든다.

## 임베드 광고 / Premium

플레이어는 `youtube-nocookie.com`이 아닌 `www.youtube.com/embed`를 쓴다. 임베드 iframe이 youtube.com의 로그인 쿠키를 받을 수 있어야 Premium(광고 없음)이 적용되는데, 이건 브라우저의 **써드파티 쿠키** 정책에 달려 있다.

- Chrome/Edge 기본 설정: 써드파티 쿠키 허용이 기본이라 로그인이 붙을 수 있다. 설정에서 "써드파티 쿠키 차단"을 켰다면 `[*.]youtube.com`을 예외(허용)에 추가.
- Safari(ITP), Firefox(Total Cookie Protection), Brave: 기본적으로 iframe에 로그인 쿠키가 안 붙는다고 알려져 있다. 이 경우 광고가 나오면 상단 **새 탭에서 재생**을 켜면 youtube.com 본 사이트에서 재생된다.

직접 확인하는 페이지: `http://localhost:3417/embed-test?v=<영상ID>` — 광고가 붙는 영상(인기 채널 최신 영상 등)을 여러 번 재생해 보고, 같은 영상을 youtube.com에서 연 것과 비교한다.

2026-11-25 확인 결과 (Chromium 계열, localhost:3417):
- Premium 계정(가족 멤버십)으로 로그인한 브라우저에서 실제 피드 영상 5개를 임베드로 재생 → 광고 없음.
- 로그아웃 상태의 별도 Chrome에서 같은 영상 + 인기 영상 2개를 임베드로 재생 → 역시 광고 없음. 같은 브라우저로 youtube.com 본 사이트에서 연 인기 영상은 프리롤 광고가 나왔다.
- 즉 이 조건에서는 Premium 여부와 상관없이 localhost 임베드에 광고가 붙지 않았다. YouTube 정책이 바뀌거나 다른 도메인/브라우저에서는 달라질 수 있으니 광고가 보이면 "새 탭에서 재생"을 켠다.

## 구조

```
src/
  app/
    page.tsx, channels/page.tsx, watch/page.tsx, embed-test/page.tsx, manifest.ts
    api/auth/{login,callback,logout}  OAuth (state 쿠키로 CSRF 방지)
    api/channels   구독 목록 (저장본, ?refresh=1 이면 API 재호출)
    api/selection  선택 저장 (PUT)
    api/settings   Shorts 숨기기 / 재생 방식 (PUT)
    api/feed       RSS + videos.list 로 피드 생성 (?refresh=1 이면 캐시 무시)
    api/status     모드/로그인 상태
  lib/  google.ts(OAuth·Data API), rss.ts, feed.ts, store.ts(JSON 파일), mock.ts
  components/  AppShell(상단바·가이드), DataProvider, Feed, VideoCard, Watch, EmbedFrame, ChannelPicker, ThemeToggle, Icons, ServiceWorker
public/        sw.js, offline.html, icons/
data/store.json        토큰·구독 목록·선택·설정 (실제 모드, 0600)
data/store.mock.json   목업 모드용 선택·설정
```
