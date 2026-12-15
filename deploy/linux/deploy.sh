#!/usr/bin/env bash
# 새 버전 배포: main 을 당겨 오고 빌드한 뒤 서비스를 다시 시작한다. bootstrap 이 /usr/local/sbin/subtube-deploy 로 깐다.
#   sudo subtube-deploy            # git pull + 빌드 + 재시작
#   sudo subtube-deploy --no-pull  # 지금 체크아웃 그대로 빌드 + 재시작
set -euo pipefail
APP_DIR=/opt/subtube/app
[[ $EUID -eq 0 ]] || { echo "sudo 로 실행하세요" >&2; exit 1; }
[[ -f /etc/subtube/subtube.env ]] || { echo "/etc/subtube/subtube.env 가 없습니다 (README 4단계)" >&2; exit 1; }
as_app() { runuser -u subtube -- env HOME=/opt/subtube PATH="/usr/local/bin:/usr/bin:/bin" "$@"; }
[[ "${1:-}" == --no-pull ]] || as_app git -C "$APP_DIR" pull --ff-only
as_app bash -c "cd '$APP_DIR' && npm ci --no-audit --no-fund && npm run build"
systemctl restart subtube.service
for _ in $(seq 30); do
  code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3417/api/status || true)
  [[ $code == 200 ]] && break
  sleep 1
done
echo "local $code ($(as_app git -C "$APP_DIR" log --oneline -1))"
[[ $code == 200 ]] || { journalctl -u subtube -n 40 --no-pager; exit 1; }
