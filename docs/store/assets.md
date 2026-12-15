# 그래픽 자산

로고를 바꾸기 전에 만든 자산은 초안이다. 로고를 바꾸면 `node scripts/gen-icons.mjs`(아이콘), `node scripts/gen-store-graphics.mjs`(피처 그래픽)를 다시 돌린다.

| 스토어 | 자산 | 규격 | 상태 | 경로 |
| --- | --- | --- | --- | --- |
| Google Play | 앱 아이콘 | 512×512, 32비트 PNG(알파), ≤1024KB | 있음. **지금 로고라 그대로 제출 금지** | `android/store/play-store-512.png` |
| Google Play | 피처 그래픽 | 1024×500, JPEG 또는 24비트 PNG(알파 없음) | 초안 만듦(글자 위주, YouTube 판 모양 없음) | `docs/store/assets/feature-graphic-1024x500.png` |
| Google Play | 휴대전화 스크린샷 | 2~8장, 변 320~3840px, 긴 변 ≤ 짧은 변×2.3, 추천 노출은 1080px 이상 9:16 4장 이상 | 4장 만듦(1080×1920, 피드 라이트·채널 선택·시청·피드 다크) | `docs/store/assets/screenshots/` |
| Google Play | 태블릿 스크린샷 | 7·10인치(선택) | 없음 | |
| 앱인토스 | 앱 아이콘 | 600×600 PNG, 투명 배경 불가 | 없음(진행 보류) | |
| App Store | 앱 아이콘 | 1024×1024 PNG, 투명·둥근 모서리 없음 | 없음 | |
| App Store | iPhone 스크린샷 | 6.9인치 1320×2868 또는 1290×2796 (App Store Connect 규격) | 없음 | |

## 스크린샷 계획(Google Play, 1080×1920 세로)

이미 있는 것: `docs/screenshots/android-landing.png`(첫 화면), `docs/screenshots/android-login-customtab.png`(로그인). 둘 다 1080×2400(20:9)이라 지금 Play 규격(16:9·9:16)에 맞지 않는다.
다만 YouTube 판 로고가 보이므로 로고를 바꾼 뒤 다시 찍는다.

찍어야 할 것(실제 계정으로, 로고·색을 바꾼 뒤)
1. 피드(라이트) — 고른 채널의 새 영상 목록
2. 채널 고르기 — subtube 만의 기능이라 가장 중요
3. 시청 화면 — 플레이어 + 고정 댓글 + 좋아요·저장 버튼
4. PIP 로 이어 보기 — 홈 화면 위 작은 창
5. 피드(다크)

주의
- 목업 모드(`SUBTUBE_MOCK=1`)는 '목업 모드' 배너와 MOCK 배지, 개발 표시가 나와 스토어용으로 쓸 수 없다(시험해 봄).
- 썸네일·제목은 다른 채널의 저작물이다. 내가 구독한 채널 중 공개적이고 무난한 것으로 찍고, 특정 채널을 홍보하는 것처럼 보이지 않게 한다.
- 스크린샷 위에 YouTube 로고를 넣지 않는다.
