# subfeed

구독 채널 중 **고른 채널만** YouTube 구독 피드처럼 보여주는 로컬용 사이트. 구독을 끊지 않고, 새 계정도 만들지 않고, 정보 채널만 모아 본다.

![피드 (다크)](docs/screenshots/feed-dark.png)

| 채널 선택 | 재생 | 라이트 / 모바일 |
| --- | --- | --- |
| ![채널 선택](docs/screenshots/channels-dark.png) | ![플레이어](docs/screenshots/player-dark.png) | ![모바일](docs/screenshots/feed-mobile-light.png) |

(스크린샷은 목업 모드)

## 기능

- Google 로그인(`youtube.readonly`)으로 내 구독 채널 목록을 가져옴 (`subscriptions.list mine=true`, 50개씩 페이지네이션)
- 채널을 체크해서 피드에 넣을 채널 선택. 검색, 선택한 것만 보기, 일괄 선택/해제. 선택은 `data/store.json`에 저장
- 고른 채널의 최신 영상을 시간순 썸네일 그리드로: 썸네일, 제목, 채널명, 올린 시간, 길이, 조회수
- 채널별 필터 칩, Shorts 숨기기(기본 켬), 라이브 표시
- 영상 클릭 → 사이트 안 모달에서 `youtube.com/embed` 로 바로 재생. "YouTube에서 열기" 버튼과, 아예 새 탭으로 재생하는 옵션
- 다크/라이트/시스템 테마, 모바일 레이아웃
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

## Google OAuth 설정 (오너가 1회)

1. [Google Cloud Console](https://console.cloud.google.com/)에서 프로젝트를 만든다 (예: `subfeed`).
2. **API 및 서비스 → 라이브러리**에서 **YouTube Data API v3**를 검색해 **사용 설정**.
3. **API 및 서비스 → OAuth 동의 화면** (새 콘솔에서는 *Google 인증 플랫폼*):
   - 사용자 유형 **외부**, 앱 이름/지원 이메일만 채우면 된다.
   - **데이터 액세스(범위)**에 `https://www.googleapis.com/auth/youtube.readonly` 추가.
   - **대상(테스트 사용자)**에 YouTube를 쓰는 본인 Google 계정을 추가. 게시 상태는 **테스트**로 둬도 된다.
4. **사용자 인증 정보 → 사용자 인증 정보 만들기 → OAuth 클라이언트 ID**:
   - 애플리케이션 유형 **웹 애플리케이션**
   - **승인된 리디렉션 URI**: `http://localhost:3417/api/auth/callback`
5. 발급된 클라이언트 ID/보안 비밀번호를 `.env.local`의 `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`에 넣고 `npm run dev`를 재시작.
6. 사이트에서 **Google 로그인** → "Google에서 확인하지 않은 앱" 경고가 나오면 *고급 → (앱 이름)(으)로 이동* → 허용.
7. **채널 선택**에서 채널을 체크하고 **피드**로.

참고:
- 테스트 모드 앱의 리프레시 토큰은 **7일 뒤 만료**된다. 만료되면 자동으로 로그인 화면이 나오니 다시 로그인하면 된다. 불편하면 동의 화면을 *프로덕션*으로 올리면 되지만, `youtube.readonly`는 민감 범위라 검증 전까지 경고 화면은 그대로다(본인만 쓰면 문제없음).
- 시크릿과 토큰은 커밋되지 않는다: `.env*`(예외: `.env.example`)와 `data/`는 `.gitignore`에 있다.
- 다른 포트/주소를 쓰려면 `SUBFEED_BASE_URL`과 Google 콘솔의 리디렉션 URI를 같이 바꾼다.

## API 쿼터

YouTube Data API 기본 쿼터는 하루 10,000 unit.

| 작업 | 방식 | 비용 |
| --- | --- | --- |
| 구독 목록 | `subscriptions.list` 50개/페이지 | 페이지당 1 (구독 500개면 10). 결과를 저장해 두고 "구독 목록 다시 가져오기"를 누를 때만 다시 호출 |
| 채널별 최신 영상 | 채널 RSS `feeds/videos.xml?channel_id=` (채널당 최근 15개) | 0 (API 아님). 서버 메모리에 10분 캐시 |
| 길이·조회수·라이브 여부 | `videos.list` 50개씩 일괄 | 호출당 1. 피드 최대 300개 → 최대 6. 영상별 1시간 캐시 |

Shorts는 RSS의 링크가 `/shorts/`인지로 구분한다 (추가 호출 없음).

## 임베드 광고 / Premium

플레이어는 `youtube-nocookie.com`이 아닌 `www.youtube.com/embed`를 쓴다. 임베드 iframe이 youtube.com의 로그인 쿠키를 받을 수 있어야 Premium(광고 없음)이 적용되는데, 이건 브라우저의 **써드파티 쿠키** 정책에 달려 있다.

- Chrome/Edge 기본 설정: 써드파티 쿠키 허용이 기본이라 로그인이 붙을 수 있다. 설정에서 "써드파티 쿠키 차단"을 켰다면 `[*.]youtube.com`을 예외(허용)에 추가.
- Safari(ITP), Firefox(Total Cookie Protection), Brave: 기본적으로 iframe에 로그인 쿠키가 안 붙는다고 알려져 있다. 이 경우 광고가 나오면 상단 **새 탭에서 재생**을 켜면 youtube.com 본 사이트에서 재생된다.

직접 확인하는 페이지: `http://localhost:3417/embed-test?v=<영상ID>` — 광고가 붙는 영상(인기 채널 최신 영상 등)을 여러 번 재생해 보고, 같은 영상을 youtube.com에서 연 것과 비교한다.

## 구조

```
src/
  app/
    page.tsx, channels/page.tsx, embed-test/page.tsx
    api/auth/{login,callback,logout}  OAuth (state 쿠키로 CSRF 방지)
    api/channels   구독 목록 (저장본, ?refresh=1 이면 API 재호출)
    api/selection  선택 저장 (PUT)
    api/settings   Shorts 숨기기 / 재생 방식 (PUT)
    api/feed       RSS + videos.list 로 피드 생성 (?refresh=1 이면 캐시 무시)
    api/status     모드/로그인 상태
  lib/  google.ts(OAuth·Data API), rss.ts, feed.ts, store.ts(JSON 파일), mock.ts
  components/  Feed, VideoCard, Player, EmbedFrame, ChannelPicker, Header, ThemeToggle
data/store.json        토큰·구독 목록·선택·설정 (실제 모드, 0600)
data/store.mock.json   목업 모드용 선택·설정
```
