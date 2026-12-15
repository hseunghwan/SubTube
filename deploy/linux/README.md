# subtube 를 Linux VM 으로 옮기기 (Oracle Cloud Always Free)

맥 미니(LaunchAgent `com.cycle.subtube` + 터널 `cycle1223`)에서 돌던 https://subtube.cycle1223.com 을
Oracle Cloud Always Free VM(Ampere A1, arm64)으로 옮기는 순서다. cycle1223.com 과 블로그는 맥의 터널에 그대로 두고,
VM 에는 subtube 만 맡는 **새 터널 `subtube`** 를 만든다. 다른 Linux VM(x86_64 포함)에서도 같은 순서로 된다.

| 파일 | 하는 일 |
| --- | --- |
| `bootstrap.sh` | 패키지·보안 업데이트 자동 적용·방화벽(SSH 만)·스왑·Node 24·cloudflared·사용자·체크아웃·systemd unit 설치. 여러 번 실행해도 된다 |
| `subtube.service` | 앱. 사용자 `subtube`, `127.0.0.1:3417`, `Restart=always`, 하드닝 |
| `cloudflared-subtube.service`, `cloudflared-subtube.yml` | subtube 전용 터널(사용자 `cloudflared`) |
| `deploy.sh` → `/usr/local/sbin/subtube-deploy` | `git pull` + `npm ci` + 빌드 + 재시작 + 상태 확인 |
| `backup.sh` → `/usr/local/sbin/subtube-backup`, `subtube-backup.timer` | 매일 03:30 `/var/lib/subtube` 를 `/var/backups/subtube` 에 묶고 14일 보관 |

VM 안의 배치:

| 경로 | 내용 | 권한 |
| --- | --- | --- |
| `/opt/subtube/app` | git 체크아웃(main) | `subtube` |
| `/etc/subtube/subtube.env` | 맥의 `.env.production.local` 사본. 체크아웃의 `.env.production.local` 이 이 파일을 가리키는 심볼릭 링크 | `root:subtube 640` |
| `/var/lib/subtube` | 데이터(`users/*.json`, `.session-secret`). unit 이 `SUBTUBE_DATA_DIR` 를 이 경로로 고정한다 | `subtube 700` |
| `/etc/cloudflared/subtube.yml`, `/etc/cloudflared/<터널 ID>.json` | 터널 설정·자격 증명 | `root:cloudflared 640` |
| `/var/backups/subtube` | 백업 | `root 700` |

## 0. Oracle 무료 티어 주의사항 (가입 전에 읽기)

- **홈 리전은 바꿀 수 없다.** Always Free 자원은 홈 리전에서만 만들 수 있다. 한국이면 `South Korea Central (Seoul)` 또는
  `South Korea North (Chuncheon)`. A1 자리가 자주 모자라는 리전이 있으니, 어느 쪽을 고를지 가입 전에 정한다.
- **A1 자리 부족**: 인스턴스를 만들 때 `Out of capacity for shape VM.Standard.A1.Flex in availability domain AD-1` 이 흔하다.
  시간을 두고 다시 시도하거나, 더 작은 크기(1 OCPU / 6 GB)로 먼저 만들고 나중에 늘리거나(Edit shape), 다른 AD 를 고른다
  (한국 리전은 AD 가 하나뿐이다). Pay As You Go 로 올리면 자리를 얻기 쉽다는 보고가 많다.
- **유휴 인스턴스 회수**: Free Tier 계정의 Always Free 인스턴스는 7일 동안 CPU(95 백분위)·네트워크·메모리(A1 만) 사용률이
  20% 아래면 "유휴"로 보고 경고 메일 뒤 정지될 수 있다. subtube 는 사용자가 적어서 거의 항상 이 조건에 걸린다.
  피하는 방법은 계정을 **Pay As You Go 로 업그레이드**하는 것이다(Always Free 한도 안에서는 요금이 나오지 않고,
  업그레이드한 계정은 유휴 회수 대상이 아니라는 보고가 일반적이다. 정확한 조건은
  [Always Free Resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm) 문서를 다시 확인한다).
  업그레이드하면 **Budgets 에서 월 1달러 예산 알림**을 걸어 실수로 유료 자원을 만들었을 때 바로 알 수 있게 한다.
  CPU 를 일부러 태우는 스크립트로 버티는 방법은 쓰지 않는다.
- **무료 체험 30일**: 가입 직후에는 체험 크레딧으로 유료 자원도 만들어진다. 인스턴스·볼륨을 만들 때 `Always Free-eligible`
  표시가 있는지 확인한다. 체험이 끝나면 Always Free 가 아닌 자원은 정지·삭제된다.
- **무료 한도**: A1 은 합계 4 OCPU / 24 GB(월 3,000 OCPU 시간·18,000 GB 시간), 블록 스토리지(부트 볼륨 포함) 200 GB,
  바깥으로 나가는 트래픽 월 10 TB.

## 1. VM 만들기 (Oracle 콘솔, 주인이 직접)

1. Compute → Instances → **Create instance**.
2. Image: **Canonical Ubuntu 24.04** (aarch64). Oracle Linux 9 도 되지만 아래 예시는 Ubuntu 기준이다.
3. Shape: **Ampere → VM.Standard.A1.Flex**, 권장 **2 OCPU / 12 GB**(자리가 없으면 1 OCPU / 6 GB, 빌드 메모리는 아래 "빌드 메모리" 참고).
   24 GB 를 다 쓸 필요는 없다. 남겨 두면 나중에 다른 VM 에 쓸 수 있다.
4. Networking: 새 VCN + **public subnet**, **Assign a public IPv4 address** 켬. 보안 목록(Security List)의 기본 수신 규칙은
   22번(SSH)과 ICMP 뿐이다. **다른 포트를 열지 않는다**(터널은 바깥으로만 연결한다). 가능하면 22번의 원본을 집 IP 로 좁힌다.
5. SSH key: 맥에서 만든 공개 키를 붙여 넣는다.
   ```bash
   ssh-keygen -t ed25519 -f ~/.ssh/oci_subtube -C subtube-oci   # 맥에서
   cat ~/.ssh/oci_subtube.pub                                   # 이 내용을 붙여 넣기
   ```
6. Boot volume: 기본 47 GB 면 충분하다.
7. 만든 뒤 **Public IP** 를 적어 둔다.

## 2. SSH

```bash
# ~/.ssh/config (맥)
Host subtube-oci
  HostName <VM 공개 IP>
  User ubuntu            # Oracle Linux 면 opc
  IdentityFile ~/.ssh/oci_subtube
```

`ssh subtube-oci` 가 되면 다음 단계로. (선택) Tailscale 을 VM 에 깔면 `ssh subtube-oci` 를 tailnet 주소로 바꾸고
보안 목록에서 22번까지 닫을 수 있다.

## 3. bootstrap

```bash
ssh subtube-oci
curl -fsSL https://raw.githubusercontent.com/hseunghwan/subtube/main/deploy/linux/bootstrap.sh -o bootstrap.sh
sudo bash bootstrap.sh
```

처음에는 env 가 없으므로 체크아웃과 unit 설치까지만 하고 끝난다. 다시 실행하면 Node 24·cloudflared 를 최신으로 맞추고
unit 파일을 다시 깐다(앱 갱신은 `sudo subtube-deploy`).

방화벽: Oracle 의 Ubuntu 이미지는 `iptables`(`/etc/iptables/rules.v4`)로 22번만 열어 두고, 그 규칙에 부트 볼륨·메타데이터 규칙이
섞여 있어서 Oracle 은 `ufw` 로 갈아엎지 말라고 안내한다. 그래서 bootstrap 은 Ubuntu 에서 규칙을 건드리지 않고 22번만 열려 있는지
확인만 한다. Oracle Linux 에서는 firewalld 에 `ssh` 만 남긴다.

## 4. env 와 데이터 옮기기 (맥 → VM)

맥에서:

```bash
cd ~/workspace/subtube
# env: 데이터 경로 줄은 빼고 보낸다(VM 은 unit 이 /var/lib/subtube 로 고정한다)
grep -v '^SUBTUBE_DATA_DIR=' .env.production.local > /tmp/subtube.env
scp /tmp/subtube.env subtube-oci:/tmp/subtube.env && rm /tmp/subtube.env
# 데이터 1차 복사 (서비스는 계속 돈다. 최종 복사는 6단계 전환 때 한 번 더)
rsync -a --exclude '*.tmp' data/ subtube-oci:/tmp/subtube-data/
```

VM 에서:

```bash
sudo install -o root -g subtube -m 640 /tmp/subtube.env /etc/subtube/subtube.env && rm /tmp/subtube.env
sudo rsync -a /tmp/subtube-data/ /var/lib/subtube/ && rm -rf /tmp/subtube-data
sudo chown -R subtube:subtube /var/lib/subtube && sudo chmod 700 /var/lib/subtube
sudo subtube-deploy --no-pull        # npm ci + 빌드 + 시작, 마지막 줄이 "local 200 (...)"
```

- `SUBTUBE_TOKEN_KEY` 가 env 에 같이 들어가므로 암호화된 토큰을 그대로 쓴다. `.session-secret` 도 같이 옮기므로
  사용자 세션(로그인 상태)이 유지된다. **이 키가 바뀌면 모두 다시 로그인해야 한다.**
- Google OAuth 리디렉션 URI 는 도메인이 그대로라 바꿀 것이 없다.
- 로그: `journalctl -u subtube -f`

## 5. subtube 전용 터널 만들기

터널은 맥에서 만든다(맥의 `~/.cloudflared/cert.pem` 으로 계정 인증이 이미 돼 있다). `~/.cloudflared/config.yml` 과
기존 터널 `cycle1223` 은 건드리지 않는다.

```bash
# 맥
cloudflared tunnel create subtube          # 출력의 터널 ID 를 적어 둔다. ~/.cloudflared/<ID>.json 이 생긴다
scp ~/.cloudflared/<ID>.json subtube-oci:/tmp/
```

VM 에서:

```bash
sudo install -o root -g cloudflared -m 640 /tmp/<ID>.json /etc/cloudflared/<ID>.json && rm /tmp/<ID>.json
sudo cp /opt/subtube/app/deploy/linux/cloudflared-subtube.yml /etc/cloudflared/subtube.yml
sudo sed -i 's/<TUNNEL-ID>/<ID>/g' /etc/cloudflared/subtube.yml
sudo chown root:cloudflared /etc/cloudflared/subtube.yml && sudo chmod 640 /etc/cloudflared/subtube.yml
sudo cloudflared tunnel --config /etc/cloudflared/subtube.yml ingress validate
sudo systemctl enable --now cloudflared-subtube
journalctl -u cloudflared-subtube -n 20     # "Registered tunnel connection" 4줄
```

이 시점에는 DNS 가 아직 맥의 터널을 가리키므로 VM 으로는 트래픽이 오지 않는다.

(선택) 전환 전 확인용 주소: `subtube.yml` 의 ingress 맨 위에 `- hostname: subtube-vm.cycle1223.com` /
`service: http://127.0.0.1:3417` 을 넣고 재시작한 뒤 맥에서 `cloudflared tunnel route dns subtube subtube-vm.cycle1223.com`.
`https://subtube-vm.cycle1223.com/api/status` 가 응답하면 터널 경로가 맞다(이 주소에서는 OAuth 로그인이 되지 않는다).
확인이 끝나면 ingress 줄과 DNS 레코드를 지운다.

## 6. 전환 (DNS cutover, 중단 1~2분)

데이터는 사용자 파일이라 두 곳에서 동시에 쓰면 안 된다. 맥을 멈추고 → 마지막 데이터를 옮기고 → DNS 를 바꾼다.

```bash
# 맥: 1) 앱 중지 (여기서부터 subtube 는 502)
launchctl bootout gui/$(id -u)/com.cycle.subtube
# 2) 마지막 데이터 복사
cd ~/workspace/subtube && rsync -a --delete --exclude '*.tmp' data/ subtube-oci:/tmp/subtube-data/
ssh subtube-oci 'sudo rsync -a --delete /tmp/subtube-data/ /var/lib/subtube/ && rm -rf /tmp/subtube-data \
  && sudo chown -R subtube:subtube /var/lib/subtube && sudo systemctl restart subtube'
# 3) DNS: subtube.cycle1223.com 의 CNAME 을 새 터널로 (프록시 레코드라 몇 초 안에 반영된다)
cloudflared tunnel route dns --overwrite-dns subtube subtube.cycle1223.com
# 4) 확인
curl -s https://subtube.cycle1223.com/api/status
```

브라우저에서 로그인 상태 유지, 피드, 영상 재생을 확인한다. 안드로이드 앱도 같은 주소라 따로 할 일이 없다.
맥의 `config.yml` 에 남은 `subtube.cycle1223.com` ingress 줄은 DNS 가 더는 그쪽을 가리키지 않으므로 무해하다
(정리는 8단계에서).

## 7. 되돌리기 (VM → 맥)

```bash
# 맥
ssh subtube-oci 'sudo systemctl stop subtube'                 # VM 쪽 쓰기 중지
ssh subtube-oci 'sudo tar -C /var/lib/subtube -cf - .' | tar -C ~/workspace/subtube/data -xf -   # VM 에서 바뀐 데이터 가져오기
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.cycle.subtube.plist
cloudflared tunnel route dns --overwrite-dns cycle1223 subtube.cycle1223.com
curl -s https://subtube.cycle1223.com/api/status
```

맥과 VM 은 같은 `SUBTUBE_TOKEN_KEY` 와 `.session-secret` 를 쓰므로 데이터를 어느 쪽으로 옮겨도 그대로 읽힌다.
VM 이 아예 죽었으면 데이터 가져오기를 건너뛰고(맥의 데이터는 6단계 시점 그대로 남아 있다) 나머지만 한다.

## 8. 안정된 뒤 맥 정리 (1~2주 뒤)

```bash
# 맥: LaunchAgent 를 끄고 다시 켜지지 않게 한다
launchctl bootout gui/$(id -u)/com.cycle.subtube 2>/dev/null || true
launchctl disable gui/$(id -u)/com.cycle.subtube
mv ~/Library/LaunchAgents/com.cycle.subtube.plist ~/Library/LaunchAgents/com.cycle.subtube.plist.disabled
```

- `~/.cloudflared/config.yml` 에서 `subtube.cycle1223.com` 줄을 지우는 것은 선택이다. 지울 때는 백업을 남기고
  `cloudflared tunnel --config ~/.cloudflared/config.yml ingress validate` 후 터널 프로세스를 다시 띄운다
  ([operations.ko.md](../../docs/operations.ko.md)). cycle1223.com·블로그 줄은 그대로 둔다.
- 맥의 `~/workspace/subtube/data` 는 마지막 백업으로 남겨 두거나 지운다(토큰은 암호화돼 있다).
- `docs/operations.ko.md` 의 운영 위치를 VM 기준으로 고친다.

## 운영

```bash
sudo subtube-deploy                  # main 을 당겨 와서 배포
sudo systemctl restart subtube       # 재시작
journalctl -u subtube -f             # 앱 로그
journalctl -u cloudflared-subtube -f # 터널 로그
sudo subtube-backup                  # 지금 백업
ls -lh /var/backups/subtube          # 백업 목록
sudo bash /opt/subtube/app/deploy/linux/bootstrap.sh   # Node·cloudflared·unit 갱신
```

백업은 VM 안에만 쌓인다. VM 이 사라질 때를 대비해 맥에서 가끔 가져온다:
`rsync -a subtube-oci:/var/backups/subtube/ ~/Backups/subtube/` (root 소유라 필요하면 `--rsync-path="sudo rsync"`).
백업 안의 토큰은 암호화돼 있고 키는 env 파일에만 있으니, **`SUBTUBE_TOKEN_KEY` 사본을 비밀번호 관리자에 따로 보관**한다.

복원: `sudo systemctl stop subtube && sudo tar -C /var/lib -xzf /var/backups/subtube/subtube-data-<날짜>.tar.gz && sudo systemctl start subtube`

## 빌드 메모리

`next build` 는 이 저장소에서 최대 1~2 GB 를 쓴다. 실행(`next start`)은 200 MB 안팎이다.

- **A1 2 OCPU / 12 GB 이상**: VM 에서 그대로 빌드한다.
- **A1 1 OCPU / 6 GB**: VM 에서 빌드해도 된다. bootstrap 이 메모리 8 GB 미만이면 4 GB 스왑을 만든다. 빌드가 몇 분 걸린다.
- **E2.1.Micro(AMD, 1 GB)처럼 아주 작은 VM**: 스왑이 있어도 빌드가 매우 느리거나 OOM 으로 죽을 수 있다. 이때는 다른 곳에서 빌드하고
  결과만 올린다. 같은 커밋·같은 env(`NEXT_PUBLIC_SENTRY_DSN` 은 빌드 때 번들에 들어간다)로 빌드해야 한다.
  ```bash
  # 빌드 머신(맥 또는 Linux): 운영 env 로 빌드
  git checkout <배포할 커밋> && npm ci && npm run build
  rsync -a --delete --exclude cache .next/ subtube-oci:/tmp/next-build/
  # VM: 같은 커밋으로 체크아웃하고 node_modules 는 VM 에서 설치(플랫폼별 패키지 때문), 빌드 결과만 바꿔 끼운다
  sudo -u subtube git -C /opt/subtube/app checkout <같은 커밋>
  sudo -u subtube bash -c 'cd /opt/subtube/app && HOME=/opt/subtube npm ci --no-audit --no-fund'
  sudo rsync -a --delete --exclude cache /tmp/next-build/ /opt/subtube/app/.next/ && sudo chown -R subtube:subtube /opt/subtube/app/.next
  sudo systemctl restart subtube
  ```
  빌드 머신이 맥(darwin)이어도 `.next` 의 결과물은 JS 라 Linux 에서 돈다. 다만 위처럼 커밋과 Next 버전이 정확히 같아야 한다.
