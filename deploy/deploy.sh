#!/bin/zsh
# 운영은 Oracle Cloud VM 으로 옮겼다(2026-12-16). 새 버전은 맥에서 빌드해서 VM 에 올린다.
#   ./deploy/deploy.sh            → deploy/linux/release.sh subtube-oci
# 맥의 LaunchAgent(com.cycle.subtube)와 ~/workspace/subtube 체크아웃은 되돌리기용으로 예전 버전 그대로 둔다
# (그 체크아웃에서 이 스크립트를 돌리지 않는다). 되돌리는 순서는 deploy/linux/README.md 7단계.
set -euo pipefail
exec "$(dirname "$0")/linux/release.sh" "${1:-subtube-oci}"
