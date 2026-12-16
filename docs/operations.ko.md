# subtube.cycle1223.com 운영 메모

공개 인스턴스 https://subtube.cycle1223.com 을 운영하는 방법이다. 직접 설치하려면 [self-hosting.md](self-hosting.md)를 본다.
맥 미니에서 상시 실행하고 Cloudflare Tunnel 로 공개한다. Oracle Cloud VM 으로 옮기는 순서는 [deploy/linux/README.md](../deploy/linux/README.md).

| 구성 | 위치 |
| --- | --- |
| 운영 체크아웃 | `~/workspace/subtube` (main 브랜치) |
| 운영 env | `~/workspace/subtube/.env.production.local` (커밋 금지): `GOOGLE_CLIENT_ID/SECRET`, `SUBTUBE_BASE_URL=https://subtube.cycle1223.com`, `SUBTUBE_ALLOWED_EMAILS`(`*`), `SUBTUBE_DATA_DIR`, `SUBTUBE_TOKEN_KEY`(토큰 암호화 키, 사본은 1Password 등 데이터 폴더 밖에 보관), `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`(소스맵 업로드용 org 토큰, `~/.subtube-sentry/org-auth-token` 사본) |
| 데이터 | `~/workspace/subtube/data/` (`users/<google-sub>.json`, `.session-secret`), 권한 700/600. 사용자 파일의 OAuth 토큰은 `tokensEnc`(AES-256-GCM)로 암호화돼 있다 |
| 서비스 | LaunchAgent `com.cycle.subtube`, `next start -H 127.0.0.1 -p 3417`, KeepAlive. `deploy/com.cycle.subtube.plist` 는 경로가 빈 템플릿이고 `./deploy/install-launchd.sh` 가 채워서 `~/Library/LaunchAgents/` 에 넣는다 |
| 로그 | `~/Library/Logs/subtube.log` |
| 터널 | `~/.cloudflared/config.yml` 의 `subtube.cycle1223.com → http://127.0.0.1:3417` (터널 `cycle1223`, LaunchDaemon `com.cycle1223.tunnel`) |

자주 쓰는 명령:

```bash
# 새 버전 배포 (main 에 합친 뒤)
cd ~/workspace/subtube && ./deploy/deploy.sh
# LaunchAgent 설치·다시 설치 (plist 템플릿을 바꿨을 때)
./deploy/install-launchd.sh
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

Google OAuth 클라이언트의 승인된 리디렉션 URI 에는 `http://localhost:3417/api/auth/callback` 과
`https://subtube.cycle1223.com/api/auth/callback` 이 들어 있다. 안드로이드 앱도 같은 콜백을 쓴다([android/README.md](../android/README.md)).

## 오류 모니터링 (Sentry)

- 조직 `cycle1223` (https://cycle1223.sentry.io, 미국 리전, Developer 무료 요금제), 계정 hyunsh.cycle@gmail.com(Google 로그인).
- 프로젝트: `subtube-web`(Next.js), `subtube-android`(Android), `cycle1223`(블로그, Next.js).
- 웹: `src/server/main.ts`(서버, `@sentry/node` 오류 보고만), `src/instrumentation-client.ts`(브라우저), 공통 규칙은 `src/lib/sentry.ts`.
  개발(`npm run dev`)에서는 꺼져 있고, DSN 이 없으면 운영에서도 꺼진다. 성능 추적·Session Replay 없음. 이메일·쿠키·토큰·쿼리 문자열은 보내기 전에 지운다.
- 소스맵: `npm run build` 가 `SENTRY_AUTH_TOKEN` 으로 올리고 공개 출력의 `.map` 을 지운다. 릴리스 이름은 git 커밋 SHA.
- 조직 설정에서 IP 주소 저장 안 함, 서버 쪽 데이터 스크러빙(기본 규칙 포함) 켬.
- 토큰 원본은 `~/.subtube-sentry/org-auth-token`(권한 600). 다시 만들 때는 Sentry > Settings > Auth Tokens.
