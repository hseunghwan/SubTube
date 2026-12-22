# 홍보 영상

Google Play '홍보 동영상'과 SNS 용 SubTube 소개 영상(36초, 음악·내레이션 없음)을 만드는 스크립트다.
영상 파일과 녹화 프레임은 저장소에 넣지 않는다.

| 파일 | 하는 일 |
| --- | --- |
| `copy/<언어>.json` | 화면 문구 12개 언어(앱 지원 언어와 같다). 언어를 늘리려면 파일 하나를 더 만들고 `record.mjs` 의 `LANGS` 에 넣는다 |
| `record.mjs` | ego-browser 로 운영 사이트를 휴대폰 크기(412x892)로 열어 언어별·장면별 프레임을 녹화한다 |
| `composition.html`, `timeline.js` | 한 프레임을 그리는 페이지와 장면 시간표. t(초)만으로 그림이 정해진다 |
| `render.mjs` | 헤드리스 Chromium 으로 프레임을 찍어 ffmpeg 로 H.264 MP4(무음 AAC 트랙 포함)를 만든다 |

## 장면

| 시간 | 장면 | 화면 |
| --- | --- | --- |
| 0–5초 | 문제 | '추천', '인기 급상승' 같은 꼬리표가 붙은 카드가 떠다니다 흩어진다 |
| 5–9초 | 해결 | 체크된 채널 카드 네 장이 가지런히 들어온다 |
| 9–16초 | 채널 고르기 | `/channels` 에서 검색창에 글자를 쳐서 목록을 좁혔다가 지운다(선택은 바꾸지 않는다) |
| 16–23초 | 피드 | 피드 종류 탭, 피드 스크롤, 미리보기 자동재생 |
| 23–32초 | 재생·작은 창 | 영상을 눌러 재생 화면, 제목 영역을 쓸어내려 미니 플레이어 |
| 32–36초 | 끝 화면 | SUB 아이콘과 워드마크(`assets/brand/wordmark`), 짧은 설명, Google Play 문구 |

가로(1920x1080, Play 홍보 동영상)와 세로(1080x1920, SNS) 두 판을 만든다.

## 만들기

준비: `ffmpeg`(libx264), Node.js 20+, 로그인된 ego-lite 녹화용 프로필.

```bash
cd scripts/promo-video
npm ci
npx playwright-core install chromium-headless-shell

# 1. 녹화: /tmp/subtube-promo/rec/<언어>/{channels,feed,watch}/ 에 프레임과 frames.json (12개 언어 10분 안팎)
ego-browser nodejs < record.mjs

# 2. 렌더링: /tmp/subtube-promo/out/subtube-promo-<언어>-<landscape|portrait>.mp4
node render.mjs                                   # 모든 언어, 두 판 (24개, 15분 안팎)
node render.mjs --lang en --format landscape      # 일부만
node render.mjs --still 20 --lang ja              # 한 프레임 PNG 로 확인
```

- 언어는 계정 메뉴의 언어 선택이 쓰는 저장값(localStorage `locale`)으로 바꾸고, 끝나면 지워서 '기기 설정 따르기'로 되돌린다.
  테마는 녹화 동안만 어둡게 두고 원래 값으로 되돌린다.
- 채널 선택과 구독은 바꾸지 않는다. 아바타·이메일과 직접 추가하지 않은 내 구독 채널 줄은 녹화 화면에서만 CSS 로 가린다.
- 검색어(`SEARCH`)와 재생할 영상 ID(`PLAY`)는 파일 위쪽 상수로 고친다. `ego-browser nodejs` 에는 셸 환경 변수가 넘어가지 않는다.
- 녹화를 다시 하면 탭·뒤로 가기 시점이 조금 달라질 수 있다. `timeline.js` 의 `SCENES` 에서 장면별 녹화 시작점(`at`)을 맞춘다.
- 재생 화면의 YouTube 임베드 플레이어 글자(자막 등)는 YouTube 가 정한 언어로 나온다.
