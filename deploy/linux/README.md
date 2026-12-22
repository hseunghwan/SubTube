# SubTube 를 Linux VM 에서 돌리기 (Oracle Cloud Always Free)

맥 미니(LaunchAgent `com.cycle.subtube` + 터널 `cycle1223`)에서 돌던 https://subtube.cycle1223.com 을 Oracle Cloud
Always Free VM 으로 옮기는 순서다. 메모리 1 GB 인 `VM.Standard.E2.1.Micro`(x86_64) 기준이고, Ampere A1(arm64)에서도 같다.
cycle1223.com 과 블로그는 맥의 터널에 그대로 두고, VM 에는 subtube 만 맡는 **새 터널 `subtube`** 를 만든다.

서버는 Next 런타임 없이 `node dist/server.mjs` 하나다(src/server). UI 는 정적 파일(out/)이고 같은 서버가 내보낸다.
**VM 에서는 빌드하지 않는다.** `next build` 는 1~2 GB 를 써서 1 GB VM 에서 돌던 앱을 스왑으로 밀어낸다. 맥에서 빌드해서
릴리스(약 1 MB)만 올린다.

| 파일 | 하는 일 |
| --- | --- |
| `bootstrap.sh` | 패키지·보안 업데이트 자동 적용·방화벽(SSH 만)·스왑·필요 없는 서비스 끄기·Node 24·cloudflared·사용자·폴더·systemd unit. 여러 번 실행해도 된다 |
| `release.sh` (맥에서) | 운영 env 로 빌드 → 릴리스 묶기 → VM 에 올리고 `subtube-deploy` 실행 |
| `deploy.sh` → `/usr/local/sbin/subtube-deploy` | 릴리스 풀기 → `current` 바꾸기 → 재시작 → `/healthz` 확인, 실패하면 이전 릴리스로. `--rollback` |
| `subtube.service` | 앱. 사용자 `subtube`, `127.0.0.1:3417`, `MemoryMax=400M`, 힙 256 MB, 하드닝 |
| `cloudflared-subtube.service`, `cloudflared-subtube.yml` | subtube 전용 터널(사용자 `cloudflared`) |
| `backup.sh` → `/usr/local/sbin/subtube-backup`, `subtube-backup.timer` | 매일 03:30 `/var/lib/subtube`(캐시, 요청 기록, 권한이 거절된 계정 제외)를 `/var/backups/subtube` 에 묶고 최대 6일 보관 |
| `delete-account.sh` → `/usr/local/sbin/subtube-delete-account` | 이메일로 받은 삭제 요청 처리. 계정 파일과 요청 기록의 사용자 표시를 지운다 |

VM 안의 배치:

| 경로 | 내용 | 권한 |
| --- | --- | --- |
| `/opt/subtube/releases/<버전>` | 릴리스(`dist/server.mjs`, `out/`). 최근 5개만 남는다 | `root` |
| `/opt/subtube/current` | 지금 릴리스를 가리키는 심볼릭 링크 | `root` |
| `/etc/subtube/subtube.env` | 맥의 `.env.production.local` 사본(데이터 경로·`SENTRY_AUTH_TOKEN` 제외) + `SUBTUBE_YOUTUBE_API_KEY` | `root:subtube 640` |
| `/var/lib/subtube` | 데이터(`users/*.json`, `.session-secret`, `cache/`, `ops/` 요청 기록). unit 이 `SUBTUBE_DATA_DIR` 를 이 경로로 정한다 | `subtube 700` |
| `/etc/cloudflared/subtube.yml`, `/etc/cloudflared/<터널 ID>.json` | 터널 설정·자격 증명 | `root:cloudflared 640` |
| `/var/backups/subtube` | 백업 | `root 700` |

## 0. Oracle 무료 티어 주의사항

- **홈 리전은 바꿀 수 없다.** Always Free 자원은 홈 리전에서만 만든다(이 계정은 Japan East (Tokyo), AD 하나).
- **A1 자리 부족**: `Out of capacity for shape VM.Standard.A1.Flex` 가 흔하다. E2.1.Micro 는 보통 바로 만들어진다.
- **유휴 회수**: Always Free 인스턴스는 7일 동안 CPU(95 백분위)·네트워크(A1 은 메모리도) 사용률이 20% 아래면 회수될 수 있다
  ([Always Free Resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm)). SubTube 는 이 조건에 걸린다.
  경고 메일이 오면 대응한다. CPU 를 일부러 쓰게 하지 않는다.
- **무료 한도**: E2.1.Micro 2대, A1 합계 4 OCPU / 24 GB, 블록 스토리지 200 GB, 나가는 트래픽 월 10 TB.

## 1. VM 만들기

Compute → Instances → Create instance. 이미지 **Canonical Ubuntu 24.04 Minimal**, shape **VM.Standard.E2.1.Micro**,
VCN 의 public subnet, 공인 IPv4 켬, 맥에서 만든 공개 키(`ssh-keygen -t ed25519 -f ~/.ssh/oci_subtube`). 보안 목록은 22번만 연다.

```
# ~/.ssh/config (맥)
Host subtube-oci
  HostName <VM 공개 IP>
  User ubuntu
  IdentityFile ~/.ssh/oci_subtube
  IdentitiesOnly yes
```

## 2. bootstrap

```bash
# 맥, 저장소에서
scp -r deploy/linux subtube-oci:/tmp/subtube-linux
ssh subtube-oci 'sudo bash /tmp/subtube-linux/bootstrap.sh'
```

메모리가 8 GB 보다 작고 스왑이 없으면 4 GB 스왑을 만든다. `fwupd`, `ModemManager`, `udisks2` 를 끈다(약 50 MB).
Oracle 의 Ubuntu 이미지는 iptables 로 22번만 열어 두므로 규칙을 건드리지 않고 확인만 한다.

## 3. env 와 데이터 옮기기

```bash
# 맥. 데이터 경로 줄과 SENTRY_AUTH_TOKEN(빌드 때만 필요)은 빼고, 공개 데이터 읽기용 API 키를 더한다.
cd ~/workspace/subtube
umask 077; t=$(mktemp)
grep -v -E '^(SUBTUBE_DATA_DIR|PORT|HOST|SENTRY_AUTH_TOKEN)=' .env.production.local > "$t"
printf 'SUBTUBE_YOUTUBE_API_KEY=%s\n' "$(cat ~/.subtube-secrets/youtube-api-key)" >> "$t"
scp "$t" subtube-oci:/tmp/subtube.env && rm "$t"
ssh subtube-oci 'sudo install -o root -g subtube -m 640 /tmp/subtube.env /etc/subtube/subtube.env && rm /tmp/subtube.env'
# 데이터 1차 복사(맥 서비스는 계속 돈다. 최종 복사는 6단계에서)
rsync -a --exclude '*.tmp' --exclude 'cache/' data/ subtube-oci:/tmp/subtube-data/
ssh subtube-oci 'sudo rsync -a /tmp/subtube-data/ /var/lib/subtube/ && rm -rf /tmp/subtube-data \
  && sudo chown -R subtube:subtube /var/lib/subtube && sudo chmod 700 /var/lib/subtube'
```

- systemd 는 env 파일의 값이 unit 의 `Environment=` 보다 우선하므로 env 파일에 `SUBTUBE_DATA_DIR`·`PORT`·`HOST` 를 두지 않는다.
- `SUBTUBE_TOKEN_KEY` 와 `.session-secret` 를 같이 옮기므로 암호화된 토큰과 로그인 상태가 그대로 유지된다.
- API 키(`subtube-server-public-reads`)는 YouTube Data API v3 와 VM 공인 IP 로만 쓸 수 있게 제한돼 있다. 다른 곳(맥 등)에서는
  거절되고, 서버는 그때 사용자 토큰으로 읽는다.

## 4. 릴리스 올리기 (배포할 때마다)

```bash
# 맥, 커밋되지 않은 변경 없이. 저장소 루트에 운영 .env.production.local 이 있어야 한다(NEXT_PUBLIC_* 가 UI 에 들어간다).
deploy/linux/release.sh subtube-oci
```

마지막 줄이 `deployed subtube-<시각>-<커밋>` 이면 끝이다. 새 릴리스가 `/healthz` 에 응답하지 않으면 이전 릴리스로 돌아간다.
되돌리기: `ssh subtube-oci sudo subtube-deploy --rollback`.

## 5. subtube 전용 터널

터널은 맥에서 만든다(`~/.cloudflared/cert.pem` 으로 계정 인증이 돼 있다). **맥의 `~/.cloudflared/config.yml` 과 기존 터널 `cycle1223` 은
건드리지 않는다.** `cloudflared` 는 기본 config 의 `tunnel:` 값을 먼저 쓰므로, 아래처럼 빈 설정 파일과 터널 ID 를 직접 준다.

```bash
# 맥
cloudflared tunnel create --credentials-file ~/.subtube-secrets/cloudflared-subtube.json subtube   # 터널 ID 를 적어 둔다
scp ~/.subtube-secrets/cloudflared-subtube.json subtube-oci:/tmp/<ID>.json
```

```bash
# VM
sudo install -o root -g cloudflared -m 640 /tmp/<ID>.json /etc/cloudflared/<ID>.json && rm /tmp/<ID>.json
sudo cp /tmp/subtube-linux/cloudflared-subtube.yml /etc/cloudflared/subtube.yml
sudo sed -i 's/<TUNNEL-ID>/<ID>/g' /etc/cloudflared/subtube.yml
sudo chown root:cloudflared /etc/cloudflared/subtube.yml && sudo chmod 640 /etc/cloudflared/subtube.yml
sudo cloudflared tunnel --config /etc/cloudflared/subtube.yml ingress validate
sudo systemctl enable --now cloudflared-subtube
```

전환 전 확인용 주소: `subtube.yml` 의 ingress 에 `subtube-vm.cycle1223.com` 을 넣고 맥에서 DNS 를 연결한다.

```bash
e=$(mktemp); cloudflared --config "$e" tunnel route dns --overwrite-dns <ID> subtube-vm.cycle1223.com; rm "$e"
```

이 주소에서는 Google 로그인이 되지 않는다(리디렉션 URI 는 `subtube.cycle1223.com` 만 등록돼 있다). 확인이 끝나면 ingress 줄과
DNS 레코드를 지운다.

## 6. 전환 (DNS cutover, 중단 1~2분)

데이터는 사용자 파일이라 두 곳에서 동시에 쓰면 안 된다. 맥을 멈추고 → 마지막 데이터를 옮기고 → DNS 를 바꾼다.

```bash
# 맥
launchctl bootout gui/$(id -u)/com.cycle.subtube                              # 여기서부터 subtube 는 502
cd ~/workspace/subtube && rsync -a --delete --exclude '*.tmp' --exclude 'cache/' data/ subtube-oci:/tmp/subtube-data/
ssh subtube-oci 'sudo systemctl stop subtube && sudo rsync -a --delete --exclude cache/ /tmp/subtube-data/ /var/lib/subtube/ \
  && rm -rf /tmp/subtube-data && sudo chown -R subtube:subtube /var/lib/subtube && sudo systemctl start subtube \
  && curl -s 127.0.0.1:3417/healthz'
e=$(mktemp); cloudflared --config "$e" tunnel route dns --overwrite-dns <ID> subtube.cycle1223.com; rm "$e"
curl -s https://subtube.cycle1223.com/api/status
```

브라우저에서 로그인 상태 유지, 피드, 영상 재생을, 안드로이드 앱에서 로그인을 확인한다.

## 7. 되돌리기 (VM → 맥)

맥의 계정 파일 사본은 2026-12-22 에 지웠으므로 VM 의 데이터를 꼭 먼저 옮긴다. 맥의 예전 서버에는 권한 철회 뒤 자동 삭제와 요청 기록
표시 지우기가 없으니 오래 돌리지 않는다. VM 으로 돌아온 뒤에는 맥의 `data/users/` 를 지운다.

```bash
# 맥
ssh subtube-oci 'sudo systemctl stop subtube'
ssh subtube-oci 'sudo tar -C /var/lib/subtube --exclude cache -cf - .' | tar -C ~/workspace/subtube/data -xf -
launchctl enable gui/$(id -u)/com.cycle.subtube     # 전환 때 꺼 두었으므로 먼저 켠다
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.cycle.subtube.plist
e=$(mktemp); cloudflared --config "$e" tunnel route dns --overwrite-dns cycle1223 subtube.cycle1223.com; rm "$e"
curl -s https://subtube.cycle1223.com/api/status
```

맥과 VM 은 같은 `SUBTUBE_TOKEN_KEY` 와 `.session-secret` 를 쓰고 사용자 파일 형식도 같으므로 데이터를 어느 쪽으로 옮겨도 그대로 읽힌다.
맥 쪽은 예전 Next 서버지만, 새 서버가 쓰는 캐시(`cache/`)만 모를 뿐 사용자 파일은 같다.

## 운영 데이터 API (cycle1223.com/logs)

cycle1223.com/logs 대시보드가 SubTube 의 요청 기록과 가동 상태를 읽는다. 계약은 cycle1223 저장소
`docs/ops/subtube-ops-contract.md` 이고 구현은 `src/server/ops.ts`(API), `src/lib/opsLog.ts`(기록)다.

- `GET /api/ops/health`: `/healthz` 와 같은 내용. `GET /api/ops/requests?from=<ms>&to=<ms>`: 최대 31일, 최신 20,000줄.
- `Authorization: Bearer <OPS_TOKEN>` 이 맞아야 답한다. 토큰이 없거나 틀리거나 `OPS_TOKEN` 이 설정되지 않았으면 `404 {"error":"not_found"}`.
- **`OPS_TOKEN` 이 없으면 요청 기록도 남기지 않는다.** 있으면 요청마다 한 줄을 `/var/lib/subtube/ops/requests-<UTC 날짜>.jsonl` 에 남기고,
  30일 지난 파일은 시작할 때와 6시간마다 지운다. 한 줄은 약 140 바이트(하루 1만 요청이면 1.4 MB, 30일 40 MB)다.
- 남기는 필드는 시각, 메서드, 경로(쿼리를 떼고 ID 는 `:id`), 상태, 지연, 국가(`cf-ipcountry`), 플랫폼(web/android/bot),
  사용자 표시(`u_` + sha256(Google 사용자 ID + `OPS_TOKEN`) 앞 8자), 그 요청이 쓴 YouTube 할당량뿐이다.
  IP, User-Agent 원문, referer, 쿠키, 쿼리 문자열, 이메일, 토큰은 남기지 않는다. 토큰을 바꾸면 사용자 표시도 바뀐다.
- 봇이면 `bot: {name, org, verified}` 를 더 남긴다(`src/lib/bots.ts`). 사람이면 `bot: null`, 필드가 없으면 봇 구분 이전에 쌓인 줄. `verified` 는 Google·Bing·Apple·Yandex·
  Amazon·Common Crawl·Baidu·Naver 는 역방향→정방향 DNS, OpenAI·Perplexity·DuckDuckGo·Ahrefs 는 공개 IP 대역과 대조한 결과이고(`false` 는 사칭),
  대역을 공개하지 않는 회사(Anthropic, Meta, ByteDance 등)는 `null`. UA 에 봇 표시가 없어도 HTTP 라이브러리 UA 이거나 AWS·Google Cloud·
  Oracle Cloud·DigitalOcean 대역에서 온 요청은 `name: "automation"`(미확인 자동화, `org` 는 클라우드 이름).
  검증은 응답이 나간 뒤 하고 IP 별 결과는 메모리에만 둔다. IP 대역 목록은 하루 한 번 받아 `/var/lib/subtube/cache/bot-ranges/` 에 둔다
  (그래서 VM 에서 나가는 HTTPS·DNS 가 필요하다. 받지 못하면 그 회사 봇은 `verified: null`).
- 백업(`subtube-backup`)은 `ops/` 를 넣지 않는다.
- 계정을 지우면 그 사용자의 표시를 `ops/forget.json` 에 올리고 모든 기록 파일에서 `user` 를 비운다. 표시는 `OPS_TOKEN` 으로 만들기 때문에
  **토큰을 바꾸면 예전 기록의 표시를 찾을 수 없다.** 토큰을 바꿀 때는 `ops/requests-*.jsonl` 도 함께 지운다.

처음 켤 때(코드를 먼저 배포한 뒤. 토큰 값은 화면·명령줄 인자·저장소에 남기지 않는다):

```bash
# 맥: 토큰을 만들어 비밀 폴더에 둔다(32자 이상 무작위)
umask 077; openssl rand -base64 48 | tr -d '\n' > ~/.subtube-secrets/ops-token

# 맥 → VM: /etc/subtube/subtube.env 에 OPS_TOKEN 을 넣고(있으면 바꾸고) 재시작. 값은 stdin 으로만 넘긴다.
printf 'OPS_TOKEN=%s\n' "$(cat ~/.subtube-secrets/ops-token)" | ssh subtube-oci \
  'sudo sh -c "sed -i /^OPS_TOKEN=/d /etc/subtube/subtube.env && cat >> /etc/subtube/subtube.env" && sudo systemctl restart subtube'

# 확인: 토큰 없이는 404, 토큰을 넣으면 200
curl -s -o /dev/null -w '%{http_code}\n' https://subtube.cycle1223.com/api/ops/health
curl -s -K <(printf 'header = "Authorization: Bearer %s"\n' "$(cat ~/.subtube-secrets/ops-token)") https://subtube.cycle1223.com/api/ops/health

# cycle1223(맥 미니) 쪽: 저장소의 .env.local 에 같은 값을 SUBTUBE_OPS_TOKEN 으로 넣고 cycle1223 서버를 다시 시작한다.
printf 'SUBTUBE_OPS_TOKEN=%s\n' "$(cat ~/.subtube-secrets/ops-token)" >> <cycle1223 저장소>/.env.local
```

끄려면 env 파일에서 `OPS_TOKEN` 줄을 지우고 재시작한다(이미 남은 `ops/` 파일은 `sudo rm -r /var/lib/subtube/ops` 로 지운다).

## 운영

```bash
deploy/linux/release.sh subtube-oci            # (맥) 지금 체크아웃을 빌드해서 배포
ssh subtube-oci sudo subtube-deploy --rollback  # 이전 릴리스로
ssh subtube-oci curl -s 127.0.0.1:3417/healthz  # 버전, 메모리, 오늘 쓴 YouTube 할당량
journalctl -u subtube -f                        # 앱 로그
journalctl -u cloudflared-subtube -f            # 터널 로그
sudo subtube-backup && ls -lh /var/backups/subtube
```

백업은 VM 안에만 두고 만든 지 최대 6일 안에 지운다. 연결을 해제한 계정의 데이터를 7일 안에 모두 지워야 하므로 **다른 곳으로 복사해 두지 않는다.**
작업 때문에 복사했다면 끝나는 대로 지운다.
백업 안의 토큰은 암호화돼 있고 키는 env 파일에만 있으니 **`SUBTUBE_TOKEN_KEY` 사본을 비밀번호 관리자에 따로 보관**한다.

복원: `sudo systemctl stop subtube && sudo tar -C /var/lib -xzf /var/backups/subtube/subtube-data-<날짜>.tar.gz && sudo systemctl start subtube`

가장 최근 백업으로 복원한다. 백업 뒤에 연결을 해제한 계정은 복원하면 되살아나지만, 토큰이 이미 철회돼 있어 서버가 약 4일 안에 다시 지운다.
이메일로 받은 삭제 요청은 토큰이 살아 있을 수 있으니 복원한 뒤 `subtube-delete-account` 를 다시 실행한다.

백업·삭제 스크립트는 릴리스에 들어 있지 않다. 바뀌면 따로 설치한다:

```bash
scp deploy/linux/backup.sh deploy/linux/delete-account.sh subtube-oci:/tmp/
ssh subtube-oci 'sudo install -m 755 /tmp/backup.sh /usr/local/sbin/subtube-backup \
  && sudo install -m 755 /tmp/delete-account.sh /usr/local/sbin/subtube-delete-account && rm /tmp/backup.sh /tmp/delete-account.sh'
```
