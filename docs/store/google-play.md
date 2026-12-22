# Google Play

## 1. 개발자 계정

| 항목 | 내용 | 근거 |
| --- | --- | --- |
| 비용 | US$25 1회. 선불카드 불가 | https://support.google.com/googleplay/android-developer/answer/6112435 |
| 유형 | 개인 / 조직. 만 18세 이상 | 같은 문서 |
| 개인 계정 정보 | 법적 이름·주소, 연락 이메일·전화, 개발자 이메일, 트레이더 여부. 개발자 이름(스토어 표시명)은 법적 이름과 달라도 된다 | https://support.google.com/googleplay/android-developer/answer/13628312 |
| 신원 확인 | 개인: 정부 신분증. 조직: D-U-N-S 번호 + 조직 문서 | https://support.google.com/googleplay/android-developer/answer/10841920 |
| 실기기 확인 | 신규 개인 계정은 Play Console 모바일 앱으로 실제 안드로이드 기기 접근을 확인 | 같은 문서 |
| 한국 | "Korean developers with personal developer accounts must also provide a developer phone number" (없으면 게시 차단) | 같은 문서 |
| 조직 계정 | D-U-N-S 없이는 못 만든다. 발급 최대 30일(무료). 테스트 의무가 없다 | 같은 문서 |
| 안드로이드 개발자 인증 | 2026-09-30 부터 브라질·인도네시아·싱가포르·태국 먼저, 2027 전 세계. Play 앱은 자동 등록 | https://developer.android.com/developer-verification |

**개인 vs 조직**: 개인 계정은 판매자 정보로 실명·주소가 공개될 수 있고(트레이더로 신고하면) 아래 테스트 의무가 붙는다. 조직은 사업자 + D-U-N-S 가 필요하다. SubTube 는 무료·무광고라 개인 계정이 맞다.

## 2. 신규 개인 계정의 비공개 테스트 의무

https://support.google.com/googleplay/android-developer/answer/14151465
- 2023-11-13 이후 만든 개인 계정은 프로덕션 전에 비공개 테스트를 해야 한다: "a minimum of 12 testers who have been opted in continuously for at least 14 days".
- 그다음 대시보드에서 프로덕션 액세스를 신청한다. 질문: 테스터 모집 난이도, 참여도, 피드백 요약, 대상 사용자, 가치, 첫해 예상 설치 수, 테스트로 바꾼 점, 출시 준비 판단 근거. 검토는 "usually takes seven days or less".
- 로그인이 필요한 앱은 심사용 로그인 정보를 줘야 한다. SubTube 는 Google 로그인이라 **심사용 Google 계정**(구독 채널이 몇 개 있는 계정)을 따로 만들어 둔다. 2단계 인증이 걸리면 심사자가 못 들어온다.
- 테스터 12명은 Google 계정(그룹 이메일 가능)으로 opt-in 하고 14일 내내 유지돼야 한다. 줄면 기간이 멈추거나 다시 시작된다는 사례가 많다. 여유 있게 15~20명을 모은다.
- 테스터도 SubTube 에 로그인하려면 Google OAuth 가 검증돼 있거나 OAuth 동의 화면의 테스트 사용자 목록에 있어야 한다.

## 3. AAB 와 Play App Signing

- 신규 앱은 AAB 필수(2021-08~). https://developer.android.com/guide/app-bundle
- Play App Signing: 신규 앱은 자동 사용. 우리가 서명하는 키는 **업로드 키**, 배포 서명은 Google 이 보관한 앱 서명 키. 업로드 키는 잃어버려도 재설정 가능, 앱 서명 키를 직접 관리하다 잃으면 복구 불가. https://support.google.com/googleplay/android-developer/answer/9842756
- 이미 사이드로드로 배포한 release APK(같은 `release.jks` 서명)를 쓰는 사람은 Play 버전(Google 앱 서명 키)으로 덮어쓸 수 없다. 지우고 다시 설치해야 한다. Play 에서 '업로드 키로 서명'이 아니라 '기존 키를 앱 서명 키로 업로드'를 고르면 이어지지만, 그러면 키를 잃었을 때 복구가 안 된다. 사이드로드 사용자가 적으면 Google 생성 키를 권한다.
- 빌드: `android/app/build/outputs/bundle/release/app-release.aab` (README.md 참고). minify·shrinkResources 켜짐.

## 4. 대상 API 수준

https://developer.android.com/google/play/requirements/target-sdk
- 2026-08-31 부터 신규 앱·업데이트는 **Android 16(API 36) 이상** 대상. 기존 앱은 API 35 이상이어야 새 기기 신규 사용자에게 보인다.
- subtube: targetSdk 36, compileSdk 37, minSdk 26. 충족. 2027 여름에 API 37 요구가 나올 가능성이 높으니 그때 올린다.

## 5. 데이터 보안 양식과 개인정보처리방침

- 데이터를 수집하지 않아도 양식을 내야 하고, 개인정보처리방침 URL 이 필요하다. https://support.google.com/googleplay/android-developer/answer/10787469
- 앱에서 계정을 만들 수 있으면 **계정 삭제 요청 웹 링크**가 필요하다(앱 안 삭제와 별도). https://support.google.com/googleplay/android-developer/answer/13327111
  SubTube 는 Google 로그인으로 서버에 사용자 파일을 만드므로 해당된다. `https://subtube.cycle1223.com/privacy` 의 '보관 기간과 삭제' 절을 링크하거나, 로그인 후 바로 삭제 버튼으로 가는 `/account/delete` 같은 페이지를 만들어 두면 좋다.
- 개인정보처리방침: `https://subtube.cycle1223.com/privacy` (이미 있음).

### 데이터 보안 최종 답

2026-12-22 에 코드·운영 서버 설정과 대조해 고쳤다. **Play Console 에는 아직 제출하지 않았다.** 앱 1.0.4 검토가 끝난 뒤, 고친
개인정보처리방침이 배포된 것을 확인하고 제출한다.

근거: `src/lib/store.ts`(계정 파일), `src/lib/opsLog.ts`(요청 기록), `src/lib/analytics.ts`(Google Analytics), `src/lib/sentry.ts` 와
`SubtubeApp.kt`(Sentry), `/privacy`. 광고 SDK 는 없고 안드로이드 앱의 권한은 INTERNET 뿐이다. 앱이 띄우는 웹(WebView)에서 모으는 것도
앱이 수집하는 것으로 신고한다.

| 질문 | 답 |
| --- | --- |
| 필수 사용자 데이터를 수집하거나 공유하나요? | 예 |
| 전송 중 암호화 | 예 (HTTPS 만) |
| 사용자가 데이터 삭제를 요청할 수 있나요? | 예 (앱 안 '연결 해제 및 데이터 삭제', 이메일 요청) |
| 계정 생성 방법 | OAuth(Google 로그인) |
| 계정 삭제 URL | https://subtube.cycle1223.com/privacy (7. 보관 기간과 삭제) |

아래 유형은 모두 **수집함, 공유 안 함, 임시 처리 아님, 수집은 필수**로 답한다. Oracle Cloud, Cloudflare, Sentry, Google Analytics 는
운영자 대신 처리하는 서비스 제공업체라 Play 기준 '공유'가 아니다.

| 데이터 유형 | 무엇 | 목적 | 이번에 바뀌는 것 |
| --- | --- | --- | --- |
| 위치 › 대략적인 위치 | Google Analytics 가 IP 로 정한 국가·도시, 요청 기록의 국가 | 애널리틱스 | **추가** |
| 개인 정보 › 이메일 주소 | Google 계정 이메일(계정 파일, 세션 쿠키, 거부한 로그인의 서버 로그) | 앱 기능, 계정 관리 | — |
| 개인 정보 › 사용자 ID | Google 계정 ID(sub). 요청 기록에는 해시한 표시로 남는다 | 앱 기능, 계정 관리, 애널리틱스 | **애널리틱스 더하기**(요청 기록으로 이용량·장애를 사용자별로 구분해 본다) |
| 앱 활동 › 앱 상호작용 | Google Analytics 의 페이지 조회·유입 경로·스크롤·외부 링크·다운로드·양식 사용·고정 이벤트, 요청 기록의 경로와 시각 | 애널리틱스 | **추가** |
| 앱 활동 › 앱 내 검색 기록 | 피드 검색어 최근 30개(계정 파일). 전달에 실패한 요청의 터널 로그에 검색어가 섞일 수 있다 | 앱 기능 | — |
| 앱 활동 › 기타 작업 | 구독 목록, 고른 채널, 직접 추가한 채널, 화면 설정, 좋아요·싫어요 최근 500개, '나중에 볼' 재생목록 ID | 앱 기능 | — |
| 앱 정보 및 성능 › 비정상 종료 로그 | Sentry 의 크래시·ANR 스택 트레이스 | 앱 기능, 애널리틱스 | — |
| 앱 정보 및 성능 › 진단 | 오류 메시지, 앱·OS 버전, 기기 모델과 상태, 요청 기록의 응답 상태와 걸린 시간 | 앱 기능, 애널리틱스 | — |
| 기기 또는 기타 ID | Google Analytics 쿠키(_ga)의 무작위 ID, Android 앱 1.0.4 까지의 Sentry 설치 ID. 광고 ID 는 쓰지 않는다 | 애널리틱스 | **추가** |

신고하지 않는 것: 정확한 위치, 이름, 사용자 제작 콘텐츠(댓글 작성 없음), 사진·동영상, 연락처, 금융, 건강, 메시지, 파일, 캘린더.

메모
- 검색 기록과 기타 작업은 '앱 기능'만 고른다. 웹 Sentry 보고에서 직전 조작 기록과 주소의 물음표 뒤쪽을 빼서(`src/lib/sentry.ts`)
  검색어와 영상·채널 ID 를 오류 분석용으로 모으지 않는다. **이 코드를 운영에 배포한 뒤에** Console 답을 이렇게 바꾼다. 배포 전이면
  두 유형에 '애널리틱스'를 함께 고른다.
- Android Sentry 설치 ID 는 1.0.4 다음 버전부터 보내지 않는다. 이전 버전을 쓰는 기기에서는 계속 오고, Google Analytics 쿠키도 있으므로
  '기기 또는 기타 ID'는 그대로 신고한다.
- 좋아요·재생목록 추가는 사용자가 누를 때 YouTube API 로 보낸다. **좋아요·싫어요는 서버의 계정 파일에도 최근 500개를
  저장한다**(`ratings`). 재생목록에 넣은 영상은 저장하지 않고 '나중에 볼' 재생목록의 ID 만 저장한다. 사용자가 시작한 전송이라 "공유" 가 아니다.
- '수집은 필수'는 유형마다 끌 수 없는 수집이 하나라도 있거나(통계, 오류 보고, 요청 기록), 확실하지 않으면 보수적으로 고른 답이다.
  검색 기록만 떼어 보면 검색하지 않으면 모으지 않으므로 '선택'으로 답할 여지가 있다.
- 플레이어와 썸네일은 WebView 가 Google 서버에서 직접 받는다. 사용자가 YouTube 영상을 보려고 여는 것이라 '공유'로 신고하지 않는다.
- 서버 검색 색인(`search.db`)과 영상 정보 캐시는 채널 단위의 공개 데이터이고 사용자와 이어지지 않아 신고 대상이 아니다.
- OAuth 토큰은 사용자 데이터 유형 목록에 없는 인증 정보라 따로 신고하지 않는다.
- 연결을 해제하면 계정 파일과 요청 기록의 사용자 표시를 바로 지우고, 백업에는 최대 6일 남는다. 사용자 표시가 없는 요청 기록은
  기록된 때부터 최대 32일 남고 백업하지 않는다.
- Google 에서 권한만 철회한 계정도 약 4일 안에 계정 파일을 지우고, 그 계정이 든 백업까지 7일 안에 없앤다. YouTube API 정책의 삭제 기한과
  계산은 [youtube-policy.md](youtube-policy.md)에 있다.

## 6. 콘텐츠 등급(IARC)

- 등급이 없으면 게시 못 하고 내려간다. 새 앱마다 설문, 내용이 바뀌면 다시. https://support.google.com/googleplay/android-developer/answer/9898843

### 답변 초안

| 질문 | 답 | 이유 |
| --- | --- | --- |
| 카테고리 | 그 밖의 모든 앱 유형(게임·소셜 아님) | 피드 리더 + 동영상 재생 |
| 폭력·성·언어·약물·도박 등 앱 자체 콘텐츠 | 아니요 | SubTube 가 만든 콘텐츠는 UI 뿐 |
| 사용자 간 상호작용·콘텐츠 공유 | 아니요 | 댓글 작성·메시지·공개 프로필 없음. 고정 댓글은 읽기만 |
| 사용자 위치 공유 | 아니요 | |
| 디지털 상품 구매 | 아니요 | |
| 사용자가 만든/제3자 콘텐츠를 보여 주나요? 제한 없는 웹 콘텐츠 | **예** | 사용자가 구독한 YouTube 채널의 영상·제목·썸네일·고정 댓글을 보여 준다 |

제3자 콘텐츠를 '예'로 하면 등급이 올라갈 수 있다(예: 12세·Teen 수준). 정직하게 답하는 게 맞다.

### 대상 연령(타깃층 및 콘텐츠)
- **만 18세 이상**만 선택 권장. 13세 미만을 포함하면 가족 정책(Families)과 YouTube 의 아동 관련 요건이 붙는다. 로그인 대상 YouTube 계정도 성인 위주.

## 7. 스토어 등록정보 자산 규격

https://support.google.com/googleplay/android-developer/answer/9866151 , 글자 수 https://support.google.com/googleplay/android-developer/answer/9859152

| 자산 | 규격 |
| --- | --- |
| 앱 이름 | 30자 |
| 짧은 설명 | 80자 |
| 자세한 설명 | 4000자 |
| 앱 아이콘 | 512×512, 32비트 PNG(알파), 1024KB 이하 |
| 피처 그래픽 | 1024×500, JPEG 또는 24비트 PNG(알파 없음) |
| 휴대전화 스크린샷 | 2~8장, JPEG/24비트 PNG, 변 320~3840px, 긴 변이 짧은 변의 2.3배 이하, 장당 8MB. 추천 노출 조건: 1080px 이상 16:9/9:16 4장 이상 |
| 태블릿 스크린샷(선택) | 7인치·10인치 각각, 같은 규칙 |
| 금지 | 허가 없는 제3자 상표·로고("Third-party trademarked characters or logos without proper permission") |

만든 것과 남은 것은 [assets.md](assets.md).

## 8. WebView 앱 정책

- 스팸 정책 'Webviews and Affiliate Spam': "apps whose primary purpose is to drive affiliate traffic to a website" 와 "provide a webview of a website without permission from the website owner or administrator" 를 막는다. 같은 문서 'Repetitive Content': "We don't allow apps that merely provide the same experience as other apps already on Google Play." https://support.google.com/googleplay/android-developer/answer/9899034
  → SubTube 는 오너 자신의 사이트라 '허락 없는 WebView' 에는 해당하지 않는다.
- 기능·콘텐츠·UX 정책: "We do not allow apps that only have limited functionality and content." https://support.google.com/googleplay/android-developer/answer/9898783
- JavaScript 인터페이스로 신뢰할 수 없는 웹 콘텐츠를 여는 WebView 금지(기기·네트워크 악용 정책). https://support.google.com/googleplay/android-developer/answer/9888379
  → `SubtubeAndroid` 브리지는 이 사이트 출처의 메인 프레임에만 들어가고, 외부 이동은 브라우저로 넘긴다(android/README.md). 충족.

SubTube 가 '웹사이트만 감싼 앱' 이 아니라는 근거(프로덕션 신청서·심사 메모에 쓴다)
- 홈으로 나가면 PIP 로 이어 보기(웹으로는 불가능, android/README.md 첫 줄)
- Custom Tab 로그인 + PKCE 방식 일회용 코드로 앱 세션 연결
- 시스템 뒤로 가기·전체 화면 회전·PIP 재생/일시정지 버튼 등 네이티브 처리
- 반대로, 이 정도는 '얇은 래퍼' 로 볼 심사자도 있다. 거절되면 알림(새 영상), 공유 시트로 채널 추가, 오프라인 화면 같은 네이티브 기능을 더한다.

## 9. YouTube 콘텐츠·상표 관련 Play 정책

- 지식재산권: 혼동을 일으키는 상표 사용은 정지될 수 있다("likely to cause confusion"). 저작권 콘텐츠를 허가 없이 내려받게 하는 스트리밍 앱 금지. https://support.google.com/googleplay/android-developer/answer/9888072
  → SubTube 는 다운로드가 없고 공식 임베드 플레이어만 쓴다.
- 사칭: 다른 회사와 관계를 암시하는 아이콘·이름 금지. https://support.google.com/googleplay/android-developer/answer/9888374
  → **지금 아이콘이 가장 큰 거절 사유가 될 것.** youtube-policy.md 참고.
- Play 정책 문서에 YouTube 를 직접 이름 붙인 조항은 찾지 못했다. 다만 YouTube(Google)의 신고로 내려가는 사례가 흔하다(백그라운드 재생·광고 차단 앱). SubTube 는 둘 다 하지 않는다.

## 10. 거절 위험과 대응

| 위험 | 가능성 | 대응 |
| --- | --- | --- |
| 아이콘이 YouTube 와 비슷(사칭·IP) | 높음 | 제출 전에 아이콘·대표색 교체 |
| 스크린샷·화면이 YouTube 와 같아 보임 | 중~높음 | 고유한 색·헤더, 스크린샷에 SubTube 기능(채널 고르기) 강조 |
| 최소 기능/WebView 래퍼 | 중 | 위의 네이티브 기능 목록을 신청서·심사 메모에 적기, 필요하면 기능 추가 |
| 심사자가 로그인 못 함(OAuth 미검증, 2FA) | 중 | OAuth 검증 완료 후 제출, 심사용 계정 제공, '앱 액세스' 항목에 절차 설명 |
| 프로덕션 신청 거절(테스트 부실) | 중 | 테스터 15명 이상, 14일 동안 실제 사용·피드백 기록, 피드백 반영 버전 1번 이상 올리기 |
| PIP 가 YouTube 정책 회색지대 | 낮~중 | 등록정보에 "백그라운드 재생" 류 문구 금지, 백그라운드 시 정지 유지 |
| 이름 "SubTube" | 낮~중 | 설명에 비공식 앱임을 명시, 필요하면 개명 |

## 11. 등록정보 초안

### 앱 이름(30자)
- ko: `subtube - 고른 구독만 보는 피드` (22자)
- en: `subtube: Picked Subscriptions` (29자)
- 로고·이름을 바꾸면 같이 바꾼다. "YouTube" 는 이름에 넣지 않는다.

### 짧은 설명(80자)
- ko: `구독 채널 중 고른 곳의 새 영상만 모아 보는 피드. 알고리즘 추천 없이.` (41자)
- en: `New videos from only the subscriptions you pick. No recommendations.` (68자)

### 자세한 설명 — 한국어

```
subtube 는 내 YouTube 구독 채널 가운데 직접 고른 채널의 새 영상만 시간순으로 보여 주는 피드입니다.
추천 알고리즘이나 인기 급상승 없이 보고 싶은 채널만 차분하게 따라갈 수 있어요. 기본 화면인 동영상 탭에는 쇼츠가 섞이지 않아요.

주요 기능
• 구독 채널 고르기: 구독 목록에서 피드에 넣을 채널만 켜고 끕니다. 구독하지 않은 채널도 직접 추가할 수 있어요.
• 시간순 피드: 고른 채널의 새 영상을 최신순으로 보여 줍니다.
• 바로 재생: YouTube 공식 임베드 플레이어로 재생합니다.
• 좋아요·재생목록: 보던 영상에 좋아요를 누르거나 내 재생목록, subtube 의 '나중에 볼' 재생목록에 넣을 수 있어요.
• 고정 댓글: 채널 주인이 고정한 댓글을 영상 아래에서 함께 봅니다.
• 작은 창으로 이어 보기: 재생 중에 홈으로 나가면 작은 창(PIP)으로 계속 볼 수 있어요.
• 라이트·다크 테마

로그인과 개인정보
• Google 계정으로 로그인하며, 구독 목록을 읽고 내가 누른 좋아요·재생목록 저장에만 YouTube 권한을 씁니다.
• 영상·댓글을 올리거나 고치지 않고, 구독을 바꾸지 않습니다.
• 계정 메뉴의 '연결 해제 및 데이터 삭제'로 언제든 권한을 철회하고 저장된 데이터를 지울 수 있어요.
• 광고·분석·추적 도구를 쓰지 않습니다.

subtube 는 YouTube API 서비스를 사용합니다. 사용하면 YouTube 서비스 약관(https://www.youtube.com/t/terms)에 동의하게 되며,
Google 개인정보처리방침(https://policies.google.com/privacy)이 적용됩니다.
subtube 는 YouTube 나 Google 이 만들거나 보증한 앱이 아닌 개인이 만든 비공식 앱입니다.

개인정보처리방침: https://subtube.cycle1223.com/privacy
```

### 자세한 설명 — English

```
subtube shows a chronological feed of new videos from only the YouTube subscriptions you choose.
No recommendation algorithm and no trending page, just the channels you actually want to follow. Shorts stay out of the default Videos tab.

Features
• Pick channels: toggle which of your subscriptions appear in the feed, or add a channel without subscribing.
• Chronological feed: newest videos from your picked channels first.
• Play right away with the official YouTube embedded player.
• Like and save: like a video or add it to your playlists or a private "Watch later" playlist.
• Pinned comments: see the comment the channel owner pinned, under the video.
• Keep watching in a small window (picture-in-picture) when you go home during playback.
• Light and dark themes.

Sign-in and privacy
• Sign in with Google. YouTube access is used only to read your subscriptions and to apply the likes and playlist saves you tap.
• subtube never uploads or edits videos or comments and never changes your subscriptions.
• Use "Disconnect and delete data" in the account menu to revoke access and delete stored data at any time.
• No ads, analytics or trackers.

subtube uses YouTube API Services. By using subtube you agree to the YouTube Terms of Service (https://www.youtube.com/t/terms),
and the Google Privacy Policy (https://policies.google.com/privacy) applies.
subtube is an independent, unofficial app and is not made or endorsed by YouTube or Google.

Privacy policy: https://subtube.cycle1223.com/privacy
```

### 카테고리·연락처
- 앱 / 카테고리: **동영상 플레이어 및 편집기**(대안: 엔터테인먼트). 태그: 동영상, 구독, 피드.
- 이메일(공개): 오너 연락용 주소(필수). 웹사이트: https://subtube.cycle1223.com
- 광고 포함: 아니요. 인앱 구매: 없음. 가격: 무료.

### 앱 액세스(심사용) 메모 초안
```
This app requires Google sign-in. Use the test account below. Tap "Google 로그인" → a Chrome Custom Tab opens Google sign-in → after consent you return to the app.
Account: <심사용 Google 계정>  Password: <비밀번호>  (2-step verification is off for this account)
The account is subscribed to several channels; open the menu → "채널 선택" to pick channels for the feed.
```
