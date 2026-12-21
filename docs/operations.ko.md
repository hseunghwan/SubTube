# subtube.cycle1223.com 운영 메모

공개 인스턴스 https://subtube.cycle1223.com 을 운영하는 방법이다. 직접 설치하려면 [self-hosting.md](self-hosting.md)를 본다.
Oracle Cloud Always Free VM(`VM.Standard.E2.1.Micro`, 도쿄, 메모리 1 GB)에서 돌리고 Cloudflare Tunnel `subtube` 로 공개한다
(2026-12-16 맥 미니에서 옮김). 설치·전환·되돌리기 순서는 [deploy/linux/README.md](../deploy/linux/README.md).

| 구성 | 위치 |
| --- | --- |
| 서버 | VM `subtube-oci`(맥 `~/.ssh/config`, 키 `~/.ssh/oci_subtube`). systemd `subtube.service`, `node /opt/subtube/current/dist/server.mjs`, 127.0.0.1:3417, `MemoryMax=550M` |
| 릴리스 | `/opt/subtube/releases/<시각>-<커밋>`, `current` 가 지금 것. 맥에서 `deploy/linux/release.sh` 가 빌드해서 올린다(VM 에서는 빌드하지 않는다) |
| 운영 env | VM `/etc/subtube/subtube.env`(root:subtube 640). 빌드용 원본은 맥 `~/workspace/subtube/.env.production.local`(커밋 금지): `GOOGLE_CLIENT_ID/SECRET`, `SUBTUBE_BASE_URL`, `SUBTUBE_ALLOWED_EMAILS`(`*`), `SUBTUBE_TOKEN_KEY`(사본은 데이터 폴더 밖에 보관), `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_GA_ID`, `SENTRY_AUTH_TOKEN`(빌드 때만, VM 에는 두지 않음). VM 에만 `SUBTUBE_YOUTUBE_API_KEY`(공개 데이터 읽기용, YouTube Data API v3·VM IP 로 제한, 맥 사본 `~/.subtube-secrets/youtube-api-key`)와 `SUBTUBE_QUOTA_OPTIONS=pinned-on-tap,local-rating,lazy-membership` |
| 데이터 | VM `/var/lib/subtube`(`users/<google-sub>.json`, `.session-secret`, `cache/`(공개 데이터 캐시·검색 색인 `search.db`, 백업 제외)), 권한 700/600. 토큰은 `tokensEnc`(AES-256-GCM). 매일 03:30 `/var/backups/subtube` 에 백업(14일) |
| 로그 | `journalctl -u subtube`, `journalctl -u cloudflared-subtube` |
| 터널 | 터널 `subtube`(ID `d89465a7-…`), VM `/etc/cloudflared/subtube.yml`. 자격 증명 사본 맥 `~/.subtube-secrets/cloudflared-subtube.json`. cycle1223.com·블로그는 맥의 터널 `cycle1223` 그대로 |
| 되돌리기용 | 맥 `~/workspace/subtube`(예전 Next 버전, 그대로 둔다), LaunchAgent `com.cycle.subtube`(꺼 두고 plist 는 남김), 맥 `data/`(전환 시점 사본) |

맥의 `~/.cloudflared/config.yml` 에는 `subtube.cycle1223.com` ingress 줄이 남아 있지만 DNS 가 새 터널을 가리키므로 쓰이지 않는다.
지울 때는 백업하고 `cloudflared tunnel --config ~/.cloudflared/config.yml ingress validate` 뒤 맥 터널을 다시 띄운다(블로그가 몇 초 끊긴다).

자주 쓰는 명령:

```bash
# 새 버전 배포 (main 에 합친 뒤, 이 저장소의 깨끗한 체크아웃에서)
./deploy/deploy.sh                                  # = deploy/linux/release.sh subtube-oci
ssh subtube-oci sudo subtube-deploy --rollback      # 바로 이전 릴리스로
# 상태·로그
ssh subtube-oci curl -s 127.0.0.1:3417/healthz      # 버전, 메모리, 오늘 쓴 YouTube 할당량
ssh subtube-oci journalctl -u subtube -f
ssh subtube-oci sudo systemctl restart subtube
```

요청 기록과 가동 상태는 cycle1223.com/logs 에서 본다(`/api/ops/*`, 비밀값 `OPS_TOKEN`). 켜는 순서와 남기는 필드는
[deploy/linux/README.md 의 「운영 데이터 API」](../deploy/linux/README.md#운영-데이터-api-cycle1223comlogs)에 있다.

Google OAuth 클라이언트의 승인된 리디렉션 URI 에는 `http://localhost:3417/api/auth/callback` 과
`https://subtube.cycle1223.com/api/auth/callback` 이 들어 있다. 안드로이드 앱도 같은 콜백을 쓴다([android/README.md](../android/README.md)).

## 서버 검색 백필

검색 색인은 VM `/var/lib/subtube/cache/search.db`(SQLite)이고, 구조·예산 근거는 [self-hosting.md 의 Search](self-hosting.md#search)에 있다.
누군가 피드를 열면 그 사용자의 채널이 색인 대상이 되고, 서버 안에서 5초마다 업로드 재생목록 한 페이지(1 unit)를 받는다.
기본 예산은 하루(태평양 시간) 3,000 unit이고, 프로젝트 전체가 8,000 unit을 쓰면 멈춘다.

```bash
# 오늘 쓴 할당량. 백필은 "GET playlistItems" 에 들어간다(피드의 이전 영상 읽기도 같은 항목)
ssh subtube-oci curl -s 127.0.0.1:3417/healthz
# 백필 진행: 채널 수, 첫 백필이 남은 채널, 색인 영상 수, 오늘 백필이 쓴 unit(budget)
ssh subtube-oci "sudo -u subtube node -e '
const {DatabaseSync}=require(\"node:sqlite\");const d=new DatabaseSync(\"/var/lib/subtube/cache/search.db\");
const q=s=>d.prepare(s).get();
console.log({channels:q(\"select count(*) n from channels\").n,
  pending:q(\"select count(distinct channel_id) n from sources where completed_at is null\").n,
  videos:q(\"select count(*) n from videos\").n, budget:q(\"select v from meta where k=\x27budget\x27\")?.v})'"
# 실패·정리 기록(성공한 페이지는 기록하지 않는다)
ssh subtube-oci "sudo journalctl -u subtube --since today | grep -E '\[(backfill|search)\]'"
```

멈추기: 할당량이 예상보다 빨리 줄거나 오류가 이어지면 하루 예산을 1 unit으로 낮추고 다시 띄운다(0은 받지 않아 기본값이 된다).
검색은 이미 받은 색인과 RSS 로 계속 동작한다. 다시 켤 때는 그 줄을 지우고 다시 띄운다.

```bash
ssh subtube-oci "echo SUBTUBE_SEARCH_BACKFILL_UNITS=1 | sudo tee -a /etc/subtube/subtube.env >/dev/null && sudo systemctl restart subtube"
ssh subtube-oci "sudo sed -i '/^SUBTUBE_SEARCH_BACKFILL_UNITS=/d' /etc/subtube/subtube.env && sudo systemctl restart subtube"   # 다시 켜기
```

색인을 처음부터 다시 만들려면 서비스를 멈추고 `search.db*` 세 파일을 지운 뒤 띄운다(백업 대상이 아니다).

## 오류 모니터링 (Sentry)

- 조직 `cycle1223` (https://cycle1223.sentry.io, 미국 리전, Developer 무료 요금제), 계정 hyunsh.cycle@gmail.com(Google 로그인).
- 프로젝트: `subtube-web`(Next.js), `subtube-android`(Android), `cycle1223`(블로그, Next.js).
- 웹: `src/server/main.ts`(서버, `@sentry/node` 오류 보고만), `src/instrumentation-client.ts`(브라우저), 공통 규칙은 `src/lib/sentry.ts`.
  개발(`npm run dev`)에서는 꺼져 있고, DSN 이 없으면 운영에서도 꺼진다. 성능 추적·Session Replay 없음. 이메일·쿠키·토큰·쿼리 문자열은 보내기 전에 지운다.
- 소스맵: `npm run build` 가 `SENTRY_AUTH_TOKEN` 으로 올리고 공개 출력의 `.map` 을 지운다. 릴리스 이름은 git 커밋 SHA.
- 조직 설정에서 IP 주소 저장 안 함, 서버 쪽 데이터 스크러빙(기본 규칙 포함) 켬.
- 토큰 원본은 `~/.subtube-sentry/org-auth-token`(권한 600). 다시 만들 때는 Sentry > Settings > Auth Tokens.
