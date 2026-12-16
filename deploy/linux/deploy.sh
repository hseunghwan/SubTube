#!/usr/bin/env bash
# VM 에서 릴리스를 바꾼다. bootstrap.sh 가 /usr/local/sbin/subtube-deploy 로 깐다. 빌드는 하지 않는다(release.sh 가 맥에서 한다).
#   sudo subtube-deploy /tmp/subtube-<버전>.tar.gz   릴리스 풀기 → current 바꾸기 → 재시작 → /healthz 확인, 실패하면 이전 릴리스로
#   sudo subtube-deploy --rollback                   바로 이전 릴리스로
set -euo pipefail
ROOT=/opt/subtube
REL=$ROOT/releases
KEEP=5
[[ $EUID -eq 0 ]] || { echo "sudo 로 실행하세요" >&2; exit 1; }
[[ -f /etc/subtube/subtube.env ]] || { echo "/etc/subtube/subtube.env 가 없습니다 (README 4단계)" >&2; exit 1; }
install -d -o root -g root -m 755 "$REL"

health() {
  local out
  for _ in $(seq 30); do
    out=$(curl -fsS http://127.0.0.1:3417/healthz 2>/dev/null || true)
    [[ $out == *'"ok":true'* ]] && { echo "$out"; return 0; }
    sleep 1
  done
  return 1
}

switch_to() {
  ln -sfn "$1" "$ROOT/current.new" && mv -T "$ROOT/current.new" "$ROOT/current"
  systemctl restart subtube.service
}

# 첫 배포면 비어 있다(readlink -e 는 링크가 없으면 실패한다).
prev=$(readlink -e "$ROOT/current" 2>/dev/null || true)
if [[ "${1:-}" == --rollback ]]; then
  target=$(ls -1dt "$REL"/*/ | sed 's#/$##' | grep -vx "$prev" | head -1)
  [[ -n $target ]] || { echo "되돌릴 릴리스가 없습니다" >&2; exit 1; }
  switch_to "$target"
  health && echo "rolled back to $(basename "$target")"
  exit
fi

tarball=${1:?사용법: subtube-deploy <release.tar.gz> | --rollback}
name=$(basename "$tarball" .tar.gz)
dir="$REL/$name"
rm -rf "$dir.tmp" && mkdir -p "$dir.tmp"
tar -xzf "$tarball" -C "$dir.tmp"
[[ -f $dir.tmp/dist/server.mjs && -f $dir.tmp/out/index.html ]] || { echo "릴리스에 dist/server.mjs 또는 out/index.html 이 없습니다" >&2; exit 1; }
chown -R root:root "$dir.tmp" && chmod -R go-w,a+rX "$dir.tmp"
rm -rf "$dir" && mv "$dir.tmp" "$dir"
switch_to "$dir"
if health; then
  echo "deployed $name"
  ls -1dt "$REL"/*/ | tail -n +$((KEEP + 1)) | xargs -r rm -rf
else
  journalctl -u subtube -n 40 --no-pager
  if [[ -n $prev && -d $prev && $prev != "$dir" ]]; then
    echo "새 릴리스가 응답하지 않아 $(basename "$prev") 로 되돌립니다" >&2
    switch_to "$prev"
    health >/dev/null || true
  fi
  # 실패한 릴리스는 지워서 다음 --rollback 이 고르지 않게 한다.
  [[ $(readlink -e "$ROOT/current" 2>/dev/null) == "$dir" ]] || rm -rf "$dir"
  exit 1
fi
