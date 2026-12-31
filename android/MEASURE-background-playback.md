# 백그라운드 재생 실측(에뮬레이터 API 36, WebView 159; S23U 도 같은 결과)

신호: `dumpsys audio` 의 `player piid:* event:started|stopped`(AudioTrack 단위),
`dumpsys power`(절전 상태·Wake Lock), `/proc/<pid>/stat` 의 프로세스 상태,
`dumpsys activity processes` 의 `isFrozen`.

## 결과

| 실험 | 결과 |
|---|---|
| HOME(화면 켜진 채 백그라운드) | 정지 없음. Chromium 의 백그라운드 정책은 화면 OFF 가 깨운다 |
| 화면 OFF(SLEEP) | 6~16초 뒤 AudioTrack 정지. 재생 시작 시점과 화면 OFF 시점의 차이와 무관하게 화면 OFF 시점 기준 |
| Cached Apps Freezer | 정지 후에도 앱·렌더러 프로세스 상태 S(동결 아님), oom_adj 200. Freezer 는 원인 아니다 |
| Foreground Service + MediaSession | 정지 후에도 살아 있음. 시스템이 세션을 내려놓는 게 아니다 |
| Partial Wake Lock(5분, 백그라운드 예약 동안) | Wake Lock 은 실제로 잡힌다(`subtube:playback` ACQ 확인) |
| 정지 후 앱에서 재생 재전송(25초 주기, 부분 Wake Lock 유지) | 리스너에 닿는 재전송(`subtube:cmd`)과 iframe YouTube API 로 곧장 보내는 재전송(`postMessage playVideo`) 둘 다 AudioTrack 을 되살리지 못함. 되살아나는 건 화면을 켰을 때뿐 |
| 화면 OFF 직후 재전송(1~10초 창) | 닿지 않음. 화면 OFF 직후 WebView 의 JS 실행이 멈춘다(console 실측). Chromium 의 AudioTrack 정지는 그보다 뒤(10초 안팎)에 일어난다 |
| evaluateJavascript 자체 | 화면이 완전히 꺼지기 전까지는 실행된다(console 실측). JS 가 죽어서 못 사는 게 아니다 |
| `AudioTrack: stop(N): called with M frames delivered` | 정지가 underrun 이 아니라 호출된 stop. 공급 고갈이 아니라 미디어 코드가 스스로 내린다 |

## 해석

- 정지는 프로세스 동결·포커스 상실·서비스 소멸·CPU suspend(Wake Lock 유지로도 동일)가 아니라
  **Chromium 미디어 파이프라인이 화면 OFF 를 계기로 스트림을 내리고, 꺼진 화면에서는 앱이 무엇을
  보내도 되살아나지 않는** 동작이다. Android WebView 는 AudioTrack 을 소유하지 않으므로
  앱이 오디오의 생사를 결정할 수 없다.
- 백그라운드에서 JS 타이머가 서는 것은 WebView 의 백그라운드 타이머 정책이다. 부분 Wake Lock 은
  CPU 를 깨워 두지만 타이머 재개를 되돌리지는 못한다.
- 남는 실험: 자체 `<video>`/`<audio>` 페이지로 버퍼 잔량을 읽으며 재실행하면(`src/app/embed-test/page.tsx`,
  dev 서버로 서빙해 WebView 의 BASE_URL 을 거기로 향하게 하면) YouTube 플레이어 정책과 Chromium 의
  화면 OFF 정책이 더 갈라지는지 볼 수 있다. 지금 실측은 YouTube iframe 에서 화면 OFF 가 정지의 트리거이며
  앱 쪽 재전송으로는 못 살린다는 때까지다.
- 화면 OFF 를 AudioTrack 으로 막을 수 있는 구조는 오디오를 앱이 소유하는 쪽(Media3/ExoPlayer,
  서버가 얻은 오디오 스트림을 네이티브 재생)이다.

## 재현

1. 앱 실행 → 피드 첫 영상 재생(피드를 스크롤하면 재생이 시작되지 않는다).
2. `adb shell input keyevent KEYCODE_SLEEP`
3. `adb shell "dumpsys audio | grep -E 'piid.*event:(started|stopped)'"` 로 정지 시각 확인.
4. 정지 후 `adb shell "for p in $(ps -A -o PID,ARGS | grep -E 'subtube|sandboxed' | grep -v grep | awk '{print $1}'); do printf '%s:%s:%s ' $p $(awk '{print $3}' /proc/$p/stat) $(cat /proc/$p/oom_score_adj); done"` 로 동결 여부 확인.
