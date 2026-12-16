#!/usr/bin/env bash
# /var/lib/subtube(사용자 파일, 세션 키)를 /var/backups/subtube 에 묶어 두고 14일 넘은 것은 지운다.
# subtube-backup.timer 가 매일 돌린다. 수동: sudo subtube-backup
# 토큰은 파일 안에서 암호화돼 있고 키(SUBTUBE_TOKEN_KEY)는 /etc/subtube/subtube.env 에만 있으므로 백업에는 들어가지 않는다.
# 키는 따로(비밀번호 관리자 등) 보관해야 백업에서 복원한 뒤에도 사용자가 다시 로그인하지 않아도 된다.
set -euo pipefail
SRC=/var/lib/subtube
DEST=/var/backups/subtube
KEEP_DAYS="${KEEP_DAYS:-14}"
umask 077
mkdir -p "$DEST"
out="$DEST/subtube-data-$(date +%Y%m%d-%H%M%S).tar.gz"
# 사용자 파일은 임시 파일에 쓰고 rename 하므로 tar 가 반쯤 쓴 파일을 담지 않는다. *.tmp 는 뺀다.
tar -C "$(dirname "$SRC")" --exclude='*.tmp' --exclude='subtube/cache' --exclude='subtube/ops' -czf "$out.part" "$(basename "$SRC")"
mv "$out.part" "$out"
find "$DEST" -name 'subtube-data-*.tar.gz' -mtime +"$KEEP_DAYS" -delete
echo "backup $out ($(du -h "$out" | cut -f1))"
