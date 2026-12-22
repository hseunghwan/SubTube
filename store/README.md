# 스토어 이미지

Google Play 휴대전화 스크린샷(1080×1920, 9:16)과 피처 그래픽(1024×500)을 HTML 템플릿에서 언어별로 만든다.
결과는 `store/out/play/<언어>/` 에 JPEG 로 만든다(`01-feed.jpg` … `06-theme.jpg`, `feature-graphic.jpg`). 다른 채널의 영상 썸네일이 들어 있어 공개 저장소에는 넣지 않는다(`store/out` 은 `.gitignore`).

| 파일 | 하는 일 |
| --- | --- |
| `slides.json` | 장 순서, 쓸 템플릿, 휴대폰에 넣을 캡처 이름, 이미지 크기 |
| `locales/<언어>.json` | 장별 헤드라인 두 줄(`slides`, 장점 장은 `items` 세 줄 더), 피처 그래픽 문구(`feature`), Play 등록정보(`listing`: 앱 이름·짧은 설명·자세한 설명) |
| `template/theme.css` | 색과 글꼴(언어별 글꼴 대체 포함). 여기 한곳에서만 바꾼다 |
| `template/phone.html`, `benefits.html`, `feature.html` | 레이아웃: 로고·워드마크, 헤드라인 두 줄(둘째 줄은 회색), 휴대폰 틀과 앱 화면. `benefits` 는 헤드라인 아래에 장점 세 줄(체크 표시·제목·보조 문구)을 둔다 |
| `template/render.js` | `?lang=&slide=` 로 문구·캡처·워드마크를 채우고, 헤드라인이 넘치면 글자를 줄인 뒤 휴대폰을 그 아래에 붙인다 |
| `capture.sh`, `capture.ego.js` | 운영 사이트 화면을 ego-lite 로 찍어 `captures/<언어>/` 에 둔다(저장소에 넣지 않는다) |
| `render.mjs` | 모든 언어 × 장을 그리고 `out/preview-<언어>.png` 미리보기를 만든다 |

로고는 `public/icons/logo-mark.svg`, 워드마크는 `assets/brand/wordmark/subtube-wordmark.svg` 를 그대로 읽는다. 로고를 바꾸면 다시 그리기만 하면 된다.

## 쓰는 법

```bash
npm --prefix store install                   # playwright-core (앱과 따로)
npx --prefix store playwright-core install chromium-headless-shell   # 또는 CHROME_PATH=<크롬 실행 파일>
npm run store:capture                        # 운영 화면 다시 찍기(ego-lite, 기본 프로필 hyunsh.cycle). 일부: store/capture.sh ko,en
npm run store:render                         # 전부 그리기
npm run store:render -- --lang ko,en --slide feed,feature   # 일부만
npm run store:preview                        # 미리보기 서버. 템플릿·문구를 고치고 브라우저를 새로고침하면 바로 보인다
```

## 고치는 법

- **문구 수정**: `locales/<언어>.json` 의 `slides.<장>.line1/line2` 또는 `feature` 를 고치고 `npm run store:render -- --lang <언어>`.
- **장 추가**: `slides.json` 의 `slides` 에 `{ "id": "…", "template": "phone", "capture": "…" }` 를 넣고, 모든 `locales/*.json` 의 `slides` 에 같은 id 로 두 줄을 넣는다. 새 화면이 필요하면 `capture.ego.js` 에 찍는 단계를 더한다.
- **언어 추가**: 앱에 그 언어가 있어야 한다(`src/messages/<언어>.json`, `src/lib/locale.ts`). `locales/<언어>.json` 을 만들고 `store/capture.sh <언어>` 로 찍은 뒤 그린다.
- **글꼴**: `template/theme.css` 의 `--font` 와 `:lang(...)` 규칙. 맥 시스템 글꼴(SF, Apple SD Gothic Neo, Hiragino, PingFang, Sukhumvit/Thonburi)을 먼저 쓰고 없으면 Noto 로 넘어간다.

## 캡처 규칙

- 운영 사이트 실제 화면만 쓴다(목업 데이터 금지). 언어마다 앱의 언어 설정으로 그 언어 UI 를 찍는다.
- 피드 채널은 계정에 "직접 추가"로 넣은 공개 채널(NASA, Blender Studio, Google for Developers, Android Developers, Kurzgesagt, TED)이다. 촬영 스크립트는 채널 선택과 구독을 바꾸지 않는다.
- 계정 아바타는 회색 원으로 가리고, 이메일이 나오는 계정 메뉴는 찍지 않는다. 채널 선택 화면은 '선택한 채널만'을 켜서 내 구독 목록이 보이지 않게 한다.
- YouTube 플레이어 문구는 그 언어로 보이도록 임베드 주소에 `hl` 을 붙여 다시 연다(그 언어 브라우저에서 보는 것과 같다).
- 피드는 맨 위 한 장(그날 올라온 영상)을 건너뛰고 둘째 카드부터 보이게 한 칸 내려 찍는다.
- 검색은 서버 검색 결과("NASA Mars", 고른 채널의 1~3년 전 영상까지)를 찍는다. 일부 화면만 다시 찍으려면 `SUBTUBE_CAPTURE_ONLY=watch-dark,search-dark store/capture.sh`.
- ego 의 `waitForFunction` 은 기기 에뮬레이션 중 멈출 때가 있어 캡처 스크립트는 `evaluate` 로 직접 기다린다. 모바일 시청 화면 제목은 `.wm-title` 이다.

## 같이 쓰는 곳

헤드라인·등록정보 문구는 `store/locales/` 가 원본이다. 홍보 영상(`scripts/promo-video/`)도 같은 파일에서 읽을 수 있고, 색과 글꼴은 `store/template/theme.css` 를 따른다.

## 장점 장 문구 원칙

`benefits` 장은 사실로 확인된 것만 쓴다.
- "YouTube Premium", "광고 없이"는 쓰지 않는다. Android 앱의 WebView 는 YouTube 에 로그인돼 있지 않아 임베드 플레이어에 Premium 혜택이 붙지 않고, 웹에서도 브라우저의 YouTube 로그인과 서드파티 쿠키에 따라 다르다. 또 YouTube 상표·광고 관련 표현은 스토어 정책 위험이 있다(`docs/store/youtube-policy.md`).
- 대신 쓰는 것: 쓰던 Google 계정으로 로그인하고 좋아요·재생목록이 내 YouTube 계정에 반영된다, 새 계정·구독 취소가 필요 없다, 공식 YouTube 임베드 플레이어로 재생한다(자막·화질·전체 화면).
