# 토스 앱스토어 = 앱인토스(Apps in Toss)

## 무엇인가

- '토스 앱스토어' 로 부를 만한 것은 **앱인토스** 다. 토스 앱 안에서 돌아가는 미니앱 플랫폼이고, 검수를 통과하면 "내 미니앱이 토스 앱에 노출" 된다.
  https://toss.im/apps-in-toss , https://toss.im/apps-in-toss/blog/apps-in-toss-getting-started
- APK·iOS 앱 같은 일반 앱을 올리는 별도의 토스 스토어는 공식 문서(개발자 사이트 사이트맵 포함) 어디에도 없다. https://developers-apps-in-toss.toss.im/
- 미니앱은 WebView(HTML/CSS/JS) 또는 React Native 로 만든다. 지금의 안드로이드 래퍼(APK/AAB)는 쓸 수 없고, 웹 코드를 앱인토스 SDK 로 다시 빌드해야 한다.

## 입점 조건

| 항목 | 내용 | 근거 |
| --- | --- | --- |
| 개인 개발자 | 가능. "사업자 등록이 없어도 미니앱을 출시할 수 있어요" | 블로그(위) |
| 사업자 필요 | 인앱 결제, 토스페이, 프로모션, 비즈 월렛, **토스 로그인**에는 사업자 필수. 인앱 광고는 수익 5,000원 넘으면 필요 | https://developers-apps-in-toss.toss.im/prepare/register-business.html |
| 나이·본인 | 콘솔 가입 만 19세 이상, 본인 명의 토스 앱. 서비스도 만 19세 이상 사용자에게만 제공 | https://developers-apps-in-toss.toss.im/prepare/console-workspace.html |
| 비용 | 가입 비용 안내 없음. "별도 제휴나 계약 없이" 시작 | 블로그 |
| SDK | 웹: `@apps-in-toss/web-framework` 설치 후 `npx ait init`, `apps-in-toss.config.ts` | https://developers-apps-in-toss.toss.im/ai-vibe-coding/tutorials/webview.md |
| 빌드 | `.ait` 파일(압축 해제 100MB 이하)을 콘솔에 올리고, 토스 앱 테스트 1회 이상 후 검토 요청 | console-workspace |
| 심사 기간 | 영업일 3~7일(콘솔 문서), 2~3일(블로그) | 위 두 곳 |
| 수수료 | 인앱 광고: 운영비 약 30% 공제 후 앱인토스 수수료 15%(현재 면제 프로모션). 인앱 결제: 앱마켓 수수료(현재 15%) + 토스 5% | https://developers-apps-in-toss.toss.im/guide/settlement.md |
| 아이콘 | 600×600 PNG, 투명 배경 불가 | console-workspace |
| UI | 앱인토스 내비게이션 바 사용, 자체 로고 추가 불가, 라이트 모드 | https://developers-apps-in-toss.toss.im/checklist/app-nongame.html |

## subtube 가 허용되는가

**지금 구조로는 안 된다고 판단한다.**

1. **로그인**: 서비스 오픈 정책 2-3 "미니앱 안 로그인은 토스 로그인만 쓸 수 있어요. 그 외 로그인 기능과 소셜·간편 로그인은 쓸 수 없어요."
   비게임 체크리스트 "토스 로그인이 아닌 자사 로그인이나 기타 로그인 방식은 제공하지 않아요."
   subtube 는 Google OAuth(YouTube 권한)가 없으면 구독 목록을 못 읽는다. 핵심 기능이 금지된 로그인에 달려 있다.
   (https://developers-apps-in-toss.toss.im/checklist/app-nongame.html , 서비스 오픈 정책 문서)
2. **외부 페이지**: 체크리스트 "자사 사이트(토스 도메인 외부)로 이동하거나 그 콘텐츠를 렌더링할 수 없어요". 오픈 정책 2-2 는 "주요 기능·흐름이 외부 링크에 의존하는 구조" 를 제한한다.
   subtube.cycle1223.com 을 그대로 감싸는 방식은 안 되고, 화면 코드를 `.ait` 안에 넣어야 한다. Google 로그인 페이지로 나가는 것도 걸린다.
3. **YouTube 임베드**: "iframe은 사용할 수 없어요. 지도, 유튜브 영상 재생 용도에 한해서만 예외적으로 허용" (예외는 바뀌거나 끝날 수 있음). 재생 자체는 허용 범위.
4. 토스 로그인을 쓰려면 사업자 등록도 필요하다.

### 그래도 하려면(재설계안, 참고만)
- 로그인 없이 공개 데이터만: 사용자가 채널 ID/핸들을 직접 추가 → 공개 RSS 로 피드, YouTube iframe 재생. 채널 목록은 기기(localStorage)나 토스 로그인 계정에 저장.
  좋아요·재생목록·구독 가져오기는 빠진다. subtube 의 정체성(내 구독 중 고르기)이 약해진다.
- 토스 로그인을 쓰면 사업자 등록(홈택스, 보통 3일)이 필요하다.
- 이 경우에도 YouTube 브랜딩 문제(youtube-policy.md)는 똑같이 적용된다.
- 결정 전에 앱인토스 콘솔의 사전 상담으로 "YouTube 공개 피드 + iframe 재생" 미니앱이 되는지 확인한다.

## 오너가 할 일(진행한다면)
1. 만 19세 이상 본인 명의 토스 앱으로 앱인토스 콘솔 가입, 워크스페이스 생성.
2. (토스 로그인을 쓸 경우) 개인사업자 등록 후 콘솔에 사업자 정보 등록(검토 영업일 2일).
3. 재설계한 웹 코드를 `@apps-in-toss/web-framework` 로 빌드해 `.ait` 업로드 → 토스 앱 테스트 → 검토 요청.
