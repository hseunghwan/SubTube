# 화면 OFF·백그라운드 재생 실측 (2027-01-01)

에뮬레이터 API 36, Android System WebView 159.0.8154.107, 운영 웹(subtube.cycle1223.com) 그대로.
실기기(S23U)에서는 아직 재지 않았다.

## 왜 멈췄나 (측정)

YouTube iframe 안 `<video>` 를 DevTools 프로토콜(`adb forward … webview_devtools_remote_<pid>`)로 붙어서
화면 OFF 전후의 미디어·페이지 이벤트를 시간순으로 기록했다.

| 시점 | 관측 |
|---|---|
| 화면 OFF | `visibilitychange`(hidden) 직후 `emptied`, `currentTime=0`. `pause` 이벤트는 없다 |
| 그 뒤 | JS 타이머는 계속 돈다(5초 tick 유지). 약 10초 뒤 AudioTrack `stop()`(정지된 파이프라인 정리) |

- **YouTube 임베드 플레이어가 페이지가 숨겨지면 스스로 영상을 비운다**(Premium 이 아닌 백그라운드 재생 차단).
  Android OS(Freezer·CPU 절전), 네트워크·버퍼, AudioFocus 는 원인이 아니었다.
- 그 아래층에 Chromium 정책도 있다. `WebMediaPlayerImpl::OnPageHidden` 이 `allow_background_video_playback_`
  를 끄고, `ShouldPausePlaybackWhenHidden()` 이 소리 있는 `<video>` 도 멈춘다(예외는 웹 PiP API·캐스팅뿐, 사용자
  제스처로 안 풀린다). iframe 에 스크립트를 넣어 가시성을 속이고 Chromium 의 정지 뒤 `play()` 를 다시 부르면
  pause → 서스펜드 → 재개 → 재검사(`OnPipelineResumed`)로 곧바로 다시 멈춘다(측정).
- 두 정책 모두 입력은 하나다: WebView 창 가시성(`BrowserViewRenderer::IsClientVisible` 의 `window_visible_`,
  `is_paused_`).

## 해결: 재생 중에는 창 가시성을 VISIBLE 로 전달

`PlaybackWebView.keepVisible` 동안 `onWindowVisibilityChanged` 에 VISIBLE 을 넘기고 `webView.onPause()` 를
부르지 않는다. 페이지가 숨겨지지 않으므로 YouTube 도 Chromium 도 멈추지 않는다.

- 켜는 때: 웹이 재생 중이라고 알릴 때, 알림·PIP·헤드셋의 재생 명령(재생 전에 먼저 켠다).
- 끄는 때: 재생이 멈추고 10초 뒤. 버퍼링(`waiting`)마다 바로 끄면 가려진 페이지가 숨겨져 YouTube 가
  영상을 비운다(측정: 화면 OFF 3초·46초 뒤 버퍼링 한 번에 끊김).
- 버퍼링 중(웹이 `buffering:true` 를 보냄)에는 10초가 지나도 끄지 않는다. 화면 OFF 중 네트워크가 끊겨 버퍼링이
  10초를 넘으면 페이지가 숨겨지고 영상이 비워져, 연결이 돌아와도 이어지지 않았다(측정: 에뮬레이터 화면 OFF 중
  네트워크 끊김 → 14초 뒤 숨김·비움). 버퍼링 동안 켜 두면 네트워크를 약 85초 끊었다 켜도 그 자리에서 이어진다.
- 포그라운드 서비스(mediaPlayback)가 프로세스를 지킨다(oom_score_adj 200 유지).

## 결과 (최종 APK)

| 시나리오 | 결과 |
|---|---|
| 재생 → 화면 OFF 316초 | 재생 유지, `currentTime` 이 실제 시간만큼 진행, 버퍼 약 120초 유지(네트워크 계속), 서비스 포그라운드 |
| 화면 OFF 중 미디어 버튼 정지(`cmd media_session dispatch pause`) | t=503 에서 정지, 세션 PAUSED. 10초 뒤 페이지 숨김·영상 비움(자원 반납) |
| 이어서 미디어 버튼 재생 | 503초 지점부터 재생, 세션 PLAYING |
| 화면 다시 켬 | 그대로 재생 중 |
| 홈(재생 중) → PIP, PIP 에서 화면 OFF 40초 | 재생 유지 |
| 앱에서 정지 → 홈 | 소리 없음, 페이지 숨김 |
| 미니 플레이어 닫기 | 서비스·알림 종료, 소리 없음 |
| 재생 알림(에뮬레이터)·잠금 화면 | 제목·채널·썸네일·진행 막대. 막대를 끌어 탐색하면 영상도 그 위치로 간다(`seek:503.851` → t≈504) |

CPU(에뮬레이터, `top` 5초 평균): 화면 ON 재생 앱 27%·렌더러 11%·코덱 7%, 화면 OFF 재생 앱 16%·렌더러 10%·코덱 7%.
화면 합성은 서지만 **영상 디코딩은 계속된다**(페이지가 보이는 상태라 Chromium 의 백그라운드 영상 트랙 끄기가
적용되지 않는다). 소리만 내는 네이티브 재생보다 전력을 더 쓴다.

## 유의

- YouTube 의 백그라운드 재생 제한(Premium 기능)을 우회하는 동작이다. YouTube API 서비스 약관·스토어 심사와
  충돌할 수 있다(docs/store/youtube-policy.md).
- YouTube 플레이어나 WebView 가 가시성 판단을 바꾸면 다시 멈출 수 있다. WebView 업데이트 뒤 위 표를 다시 잰다.

## 재현

1. 앱 실행 → 피드 첫 영상 재생.
2. `adb shell input keyevent KEYCODE_SLEEP`
3. `adb shell "dumpsys audio | grep -cE 'AudioPlaybackConfiguration.*state:started'"`(1 이면 재생 중).
4. iframe 상태: `adb forward tcp:9222 localabstract:webview_devtools_remote_$(adb shell pidof com.cycle1223.subtube)` 후
   `http://127.0.0.1:9222/json` 의 페이지에 붙어 YouTube 실행 컨텍스트에서 `document.querySelector("video")` 를 읽는다.
5. 제어: `adb shell cmd media_session dispatch pause|play` (`input keyevent` 는 화면 OFF 에서 세션에 닿지 않는다).
