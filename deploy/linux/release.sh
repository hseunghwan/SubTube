#!/usr/bin/env bash
# 맥(또는 다른 빌드 기계)에서 릴리스를 만들어 VM 에 올리고 배포한다. VM 에서는 빌드하지 않는다(1 GB 서버).
#   deploy/linux/release.sh [ssh 호스트, 기본 subtube-oci]
# 지금 체크아웃(커밋되지 않은 변경 없이)을 운영 env(.env.production.local: NEXT_PUBLIC_* 가 UI 에 들어가고,
# SENTRY_AUTH_TOKEN 이 있으면 소스맵을 올린다)로 빌드한다.
set -euo pipefail
HOST=${1:-subtube-oci}
cd "$(dirname "$0")/../.."
[[ -z $(git status --porcelain --untracked-files=no) ]] || { echo "커밋되지 않은 변경이 있습니다" >&2; exit 1; }
[[ -f .env.production.local ]] || { echo ".env.production.local 이 없습니다" >&2; exit 1; }
version="$(date +%Y%m%d-%H%M%S)-$(git rev-parse --short HEAD)"
npm ci --no-audit --no-fund
set -a; . ./.env.production.local; set +a
rm -rf out dist && npm run build
printf '%s\n' "$version" > dist/VERSION
tmp=$(mktemp -d)
tar -czf "$tmp/subtube-$version.tar.gz" dist out
echo "release subtube-$version ($(du -h "$tmp/subtube-$version.tar.gz" | cut -f1))"
scp -q "$tmp/subtube-$version.tar.gz" "$HOST:/tmp/"
ssh "$HOST" "sudo subtube-deploy /tmp/subtube-$version.tar.gz && rm -f /tmp/subtube-$version.tar.gz"
rm -rf "$tmp"
