#!/usr/bin/env bash
# subtube 를 Linux VM(Oracle Cloud E2.1.Micro·Ampere A1, Ubuntu 24.04 / Oracle Linux 9, x86_64 또는 arm64)에 준비한다.
# 여러 번 실행해도 된다(다시 실행하면 Node·cloudflared 를 최신으로 맞추고 unit 파일을 다시 깐다).
# 앱은 여기서 빌드하지 않는다. 맥에서 deploy/linux/release.sh 가 만든 릴리스를 subtube-deploy 로 올린다.
#
#   scp -r deploy/linux subtube-oci:/tmp/subtube-linux && ssh subtube-oci 'sudo bash /tmp/subtube-linux/bootstrap.sh'
#
# 하는 일: 보안 업데이트 자동 적용, 방화벽(SSH 말고 들어오는 포트 없음), 메모리가 작으면 스왑, 서버에 필요 없는 서비스 끄기,
# Node 24, cloudflared, 시스템 사용자 subtube, 폴더, systemd unit(앱·터널·백업 타이머), subtube-deploy·subtube-backup·subtube-delete-account.
set -euo pipefail

NODE_MAJOR=24
APP_USER=subtube
APP_HOME=/opt/subtube
DATA_DIR=/var/lib/subtube
ENV_DIR=/etc/subtube
ENV_FILE=$ENV_DIR/subtube.env
BACKUP_DIR=/var/backups/subtube
# 컨테이너 시험용: SKIP_SYSTEM=1 이면 패키지 업데이트·방화벽·스왑·systemctl 을 건너뛴다.
SKIP_SYSTEM="${SKIP_SYSTEM:-0}"

log() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
[[ $EUID -eq 0 ]] || { echo "sudo 로 실행하세요: sudo bash $0" >&2; exit 1; }

. /etc/os-release
case "$ID" in
  ubuntu|debian) FAMILY=deb ;;
  ol|rhel|centos|rocky|almalinux|fedora) FAMILY=rpm ;;
  *) echo "지원하지 않는 OS: $ID" >&2; exit 1 ;;
esac
case "$(uname -m)" in
  aarch64|arm64) NODE_ARCH=arm64; CF_ARCH=arm64 ;;
  x86_64) NODE_ARCH=x64; CF_ARCH=amd64 ;;
  *) echo "지원하지 않는 CPU: $(uname -m)" >&2; exit 1 ;;
esac
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

log "기본 패키지"
if [[ $FAMILY == deb ]]; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q
  [[ $SKIP_SYSTEM == 1 ]] || apt-get -y -q upgrade
  apt-get install -y -q git curl ca-certificates xz-utils tar rsync
else
  [[ $SKIP_SYSTEM == 1 ]] || dnf -y -q upgrade
  # Oracle Linux 9 에는 curl-minimal 이 깔려 있어서 curl 패키지를 따로 넣으면 충돌한다.
  dnf install -y -q git ca-certificates xz tar rsync util-linux
  command -v curl >/dev/null || dnf install -y -q curl
fi

if [[ $SKIP_SYSTEM != 1 ]]; then
  log "보안 업데이트 자동 적용"
  if [[ $FAMILY == deb ]]; then
    apt-get install -y -q unattended-upgrades
    cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
    # 커널 업데이트가 쌓이면 새벽 4시에 알아서 재부팅한다(앱·터널은 부팅 때 다시 뜬다).
    cat > /etc/apt/apt.conf.d/52subtube-reboot <<'EOF'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:00";
EOF
    systemctl enable --now unattended-upgrades.service apt-daily.timer apt-daily-upgrade.timer
  else
    dnf install -y -q dnf-automatic
    sed -i -e 's/^upgrade_type *=.*/upgrade_type = security/' -e 's/^apply_updates *=.*/apply_updates = yes/' \
      /etc/dnf/automatic.conf
    systemctl enable --now dnf-automatic.timer
  fi

  log "방화벽: SSH 만 허용"
  # 앱은 127.0.0.1 에만 붙고 cloudflared 는 바깥으로만 연결하므로 들어오는 포트가 필요 없다.
  if [[ $FAMILY == deb ]]; then
    # Oracle 의 Ubuntu 이미지는 iptables(/etc/iptables/rules.v4)로 22번만 열어 둔다. 그 규칙에는 부트 볼륨(iSCSI)·
    # 메타데이터 서버 규칙이 들어 있어서 Oracle 은 ufw 로 갈아엎지 말라고 안내한다. 그래서 규칙을 건드리지 않고 확인만 한다.
    if command -v iptables >/dev/null && [[ -f /etc/iptables/rules.v4 ]]; then
      open_ports=$(iptables -S INPUT | grep -- '-j ACCEPT' | grep -oE -- '--dport [0-9]+' | awk '{print $2}' | sort -u | tr '\n' ' ')
      echo "INPUT 에서 열린 포트: ${open_ports:-없음}"
      [[ "$open_ports" == "22 " ]] || echo "경고: 22 말고 열린 포트가 있습니다. /etc/iptables/rules.v4 를 확인하세요." >&2
    elif command -v ufw >/dev/null; then
      # Oracle 이 아닌 일반 Ubuntu
      ufw default deny incoming && ufw default allow outgoing && ufw allow OpenSSH && ufw --force enable
    else
      echo "경고: 방화벽을 찾지 못했습니다. 클라우드 보안 목록에서 22번만 열어 두세요." >&2
    fi
  else
    dnf install -y -q firewalld
    systemctl enable --now firewalld
    zone=$(firewall-cmd --get-default-zone)
    for svc in $(firewall-cmd --zone="$zone" --list-services); do
      [[ $svc == ssh ]] || firewall-cmd -q --permanent --zone="$zone" --remove-service="$svc"
    done
    for port in $(firewall-cmd --zone="$zone" --list-ports); do
      firewall-cmd -q --permanent --zone="$zone" --remove-port="$port"
    done
    firewall-cmd -q --permanent --zone="$zone" --add-service=ssh
    firewall-cmd -q --reload
    echo "firewalld($zone): $(firewall-cmd --zone="$zone" --list-services)"
  fi

  log "스왑"
  mem_mb=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
  if [[ $mem_mb -lt 8000 ]] && ! swapon --show=NAME --noheadings | grep -q .; then
    # next build 는 1~2 GB 를 쓴다. 6 GB 미만 VM 에서 빌드가 OOM 으로 죽지 않게 4 GB 스왑을 만든다.
    fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
    grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
    echo "메모리 ${mem_mb} MB: 4 GB 스왑을 켰습니다"
  else
    echo "메모리 ${mem_mb} MB, 스왑: $(swapon --show=NAME --noheadings | tr '\n' ' ')"
  fi

  timedatectl set-timezone Asia/Seoul || true

  log "서버에 필요 없는 서비스 끄기"
  # 1 GB VM 에서 메모리를 차지하지만 쓰지 않는 것들(펌웨어 업데이트, 모뎀, 디스크 자동 마운트). oracle-cloud-agent 는 콘솔 모니터링에 쓰므로 둔다.
  for svc in fwupd.service fwupd-refresh.timer ModemManager.service udisks2.service; do
    systemctl disable --now "$svc" 2>/dev/null && echo "끔: $svc" || true
  done
fi

log "Node.js $NODE_MAJOR ($NODE_ARCH)"
dist="https://nodejs.org/dist/latest-v${NODE_MAJOR}.x"
tarball=$(curl -fsSL "$dist/SHASUMS256.txt" | awk -v a="linux-${NODE_ARCH}.tar.xz" '$2 ~ a"$" {print $2}')
want="${tarball%.tar.xz}"
if [[ "$(readlink -f /usr/local/bin/node 2>/dev/null)" != "/usr/local/lib/nodejs/$want/bin/node" ]]; then
  tmp=$(mktemp -d)
  curl -fsSL -o "$tmp/$tarball" "$dist/$tarball"
  (cd "$tmp" && curl -fsSL "$dist/SHASUMS256.txt" | grep " $tarball\$" | sha256sum -c -)
  mkdir -p /usr/local/lib/nodejs
  tar -xJf "$tmp/$tarball" -C /usr/local/lib/nodejs
  rm -rf "$tmp"
  for b in node npm npx; do ln -sfn "/usr/local/lib/nodejs/$want/bin/$b" "/usr/local/bin/$b"; done
fi
echo "node $(/usr/local/bin/node --version)"

log "cloudflared ($CF_ARCH)"
cf_url="https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${CF_ARCH}"
curl -fsSL -o /usr/local/bin/cloudflared.new "$cf_url"
chmod 755 /usr/local/bin/cloudflared.new
mv /usr/local/bin/cloudflared.new /usr/local/bin/cloudflared
/usr/local/bin/cloudflared --version

log "사용자·디렉터리"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --home-dir "$APP_HOME" --create-home --shell /usr/sbin/nologin "$APP_USER"
id cloudflared >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin cloudflared
install -d -o root -g root -m 755 "$APP_HOME" "$APP_HOME/releases"
install -d -o "$APP_USER" -g "$APP_USER" -m 700 "$DATA_DIR"
install -d -o root -g "$APP_USER" -m 750 "$ENV_DIR"
install -d -o root -g root -m 700 "$BACKUP_DIR"
install -d -o root -g cloudflared -m 750 /etc/cloudflared

log "systemd unit"
units_src="$SCRIPT_DIR"
install -m 644 "$units_src/subtube.service" "$units_src/cloudflared-subtube.service" \
  "$units_src/subtube-backup.service" "$units_src/subtube-backup.timer" /etc/systemd/system/
install -m 755 "$units_src/backup.sh" /usr/local/sbin/subtube-backup
install -m 755 "$units_src/delete-account.sh" /usr/local/sbin/subtube-delete-account
install -m 755 "$units_src/deploy.sh" /usr/local/sbin/subtube-deploy
if [[ $SKIP_SYSTEM != 1 ]]; then
  systemctl daemon-reload
  systemctl enable subtube.service subtube-backup.timer
  systemctl start subtube-backup.timer
  [[ -f /etc/cloudflared/subtube.yml ]] && systemctl enable --now cloudflared-subtube.service
fi

[[ -f $ENV_FILE ]] && chown root:"$APP_USER" "$ENV_FILE" && chmod 640 "$ENV_FILE"
echo
echo "다음 단계: env 파일과 데이터를 옮기고(README 4단계), 맥에서 deploy/linux/release.sh 로 첫 릴리스를 올린다."
log "완료"
