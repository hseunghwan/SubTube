#!/bin/zsh
# 운영 체크아웃(~/workspace/subtube, main)에서 새 버전을 빌드하고 launchd 서비스를 재시작한다.
#   cd ~/workspace/subtube && ./deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.nvm/versions/node/v24.22.2/bin:$PATH"
[[ -f .env.production.local ]] || { echo ".env.production.local 이 없습니다 (.env.example 참고)"; exit 1; }
npm ci
npm run build
launchctl kickstart -k "gui/$(id -u)/com.cycle.subtube"
sleep 3
curl -fsS -o /dev/null -w "local %{http_code}\n" http://127.0.0.1:3417/api/status
