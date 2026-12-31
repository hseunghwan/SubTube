# 백그라운드 재생 원인 분리 실험 B(WebViewAssetLoader, 2026-12-31)

도구: `Bgt.kt`/`BgtActivity` + `assets/bgt/`. 앱 assets 를 `https://appassets.androidplatform.net`
으로 서빙하는 독립 WebView. 세 요소(로컬 mp3, 로컬 mp4, 원격 mp4)를 **같은 페이지에서 호스트 태그만
달라서** 재생한다.

- `index.html`: 로컬 mp3=`<audio>`, 로컬 mp4=`<video>`, 원격 mp4=`<video>`
- `audio-only.html`: 세 소스를 전부 `<audio>` 로(원격 mp4 도 audio 호스트)

1초마다 `currentTime`/남은 버퍼/`paused`/`readyState` 와 `pause`·`playing`·`visibilitychange`·`freeze`
이벤트를 브리지로 앱 로그에 적는다. 조건별로 HOME, SLEEP, HOME→SLEEP 를 각각 3분씩.
에뮬레이터 API 36, WebView 159. `webView.onPause()` 를 부르지 않는 상태(noPause)가 기본이고
부르는 조건도 확인. 포그라운드 서비스·MediaSession 은 붙이지 않은 상태다.

## 결과

| 조건 | 로컬 mp3 (`<audio>`) | 로컬 mp4 (`<audio>` 호스트) | 원격 mp4 (`<audio>` 호스트) | mp4 (`<video>`) |
|---|---|---|---|---|
| HOME(켜진 백그라운드) | 재생 유지 | (audio-only 페이지: 재생 유지) | (음원 소진까지) | 가려진 즉시 paused |
| SLEEP(화면 OFF) | 재생 유지 | 재생 유지 | 재생 유지 | 꺼진 즉시 paused |
| HOME → SLEEP | 재생 유지 | 재생 유지 | 재생 유지 | 꺼진 즉시 paused |
| SLEEP + AudioFocus 요청 제거(debug.subtube.bgt=nofocus) | 동일 | 동일 | 동일 | 동일 |
| SLEEP + 서비스/MediaSession 연결(connect 버튼) | 동일 | 동일 | 동일 | 동일 |

- 정지한 `<video>` 는 `paused=true`가 이벤트로 관측된다. 버퍼 377초가 남았고 `waiting`/`stalled`/`error`
  는 한 번도 없다. `AudioTrack: stop(N): called with M frames delivered`(호출된 stop)는 paused 된
  video 트랙이 10초 뒤 내려가는 것이다.
- `<audio>` 는 3분 이상 재생 유지, AudioTrack 정지 없음. `freeze`(백그라운드에서 setInterval 이 서는
  Chromium 정책, 화면 OFF 60초 뒤)도 소리에 영향 없음. freeze 는 JS 타이머만 세운다.
- 원격/로컬, AudioFocus 유무, 서비스 연결 여부는 결과를 바꾸지 않는다.
- earlier YouTube iframe: 10~16초 정지. YouTube 플레이어는 백그라운드에서 자기 정책으로 pause 한다
  (브리지로 playing→paused 전이가 관측됨). 즉 YouTube 정지는 위 `<video>` 규칙 위에 플레이어 정책이
  겹친 것이다.

## 결론(측정된 사실 → 추론 → 미검증)

- **측정**: 화면 OFF 와 무관하게, Chromium 은 **백그라운드의 `<video>` 를 즉시 paused 한다(표시 여부 무관,
  HOME 에서도 동일). `<audio>` 는 화면 OFF·HOME 백그라운드·freeze 를 통과한다.** 10~20초의 AudioTrack
  정지는 video pause 의 후속이고, Android OS·네트워크·버퍼·포커스·서비스는 원인이 아니다.
- **추론**: 오디오만 듣는 앱은 WebView 파이프라인으로 화면 OFF 재생이 성립한다. YouTube 의 audio
  스트림을 `<audio>` 로 태우면 iframe 보다 유리한 조건이 된다.
- **미검증**: 실제 YouTube audio 스트림(ptime URL)을 `<audio>` 에 태운 화면 OFF 재생. 서비스와
  MediaSession 이 붙은 상태의 `<audio>`(이번에는 미연결). S23U 실기 재현.

## 후속 측정(같은 날): 서비스 연결 상태의 `<audio>`

`audio-only.html#connect` 로 재생과 동시에 서비스를 붙이고(connect → `PlaybackService.start(playing=true)`,
MediaSession 활성화, AudioFocus 요청) SLEEP 185초: `<audio>`(mp3)는 `t=191`까지 재생 유지,
AudioTrack 정지 없음(`event:stopped` 는 paused 된 video 쪽만). 백그라운드 신호를 하나도 주지 않는
조건(stop 에서 onPause/pauseTimers 없음)에서도 동일. **서비스/MediaSession/AudioFocus 는 `<audio>` 의
화면 OFF 재생을 망가뜨리지 않는다(측정).** 남은 미검증은 YouTube audio 스트림 자체와 실기기뿐이다.
