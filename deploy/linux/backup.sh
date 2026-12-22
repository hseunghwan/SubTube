#!/usr/bin/env bash
# /var/lib/subtube(계정 파일, 세션 키)를 /var/backups/subtube 에 묶어 둔다. subtube-backup.timer 가 매일 03:30~03:45 에 돌린다.
# 수동: sudo subtube-backup
#
# 보관: 만든 지 4일 12시간이 넘은 백업을 다음 실행 때 지운다. 하루 한 번 돌므로 파일 하나는 5일(시작 시각 차이로 최대 5일 16분)
# 남는다. 연결을 해제한 계정의 데이터를 7일 안에 모두 지워야 하므로(YouTube API 정책 III.E.4.g) 늘리지 않는다.
# 넣지 않는 것: 요청 기록(ops/), 공개 데이터 캐시(cache/), Google 이 권한을 거절해 삭제를 기다리는 계정(authLostAt).
# 토큰은 파일 안에서 암호화돼 있고 키(SUBTUBE_TOKEN_KEY)는 /etc/subtube/subtube.env 에만 있으므로 백업에는 들어가지 않는다.
# 키는 따로(비밀번호 관리자 등) 보관해야 백업에서 복원한 뒤에도 사용자가 다시 로그인하지 않아도 된다.
set -euo pipefail
SRC="${SRC:-/var/lib/subtube}"
DEST="${DEST:-/var/backups/subtube}"
KEEP_MINUTES=$((4 * 24 * 60 + 12 * 60))
umask 077
mkdir -p "$DEST"
# 오래된 백업부터 지운다. 아래 백업이 실패해도(디스크 부족 등) 기한은 지킨다.
find "$DEST" -maxdepth 1 -name 'subtube-data-*.tar.gz*' -mmin +"$KEEP_MINUTES" -delete

name=$(basename "$SRC")
skip=$(mktemp)
trap 'rm -f "$skip"' EXIT
printf '%s\n' '*.tmp' "$name/cache" "$name/ops" > "$skip"
# 계정 파일은 들여쓰기 2칸 JSON 이라 줄 맨 앞의 키만 본다(검색어 등에 든 같은 글자는 걸리지 않는다).
for f in "$SRC"/users/*.json; do
  if [[ -f $f ]] && grep -q '^  "authLostAt":' "$f"; then echo "$name/users/$(basename "$f")" >> "$skip"; fi
done

out="$DEST/subtube-data-$(date +%Y%m%d-%H%M%S).tar.gz"
# 계정 파일은 임시 파일에 쓰고 rename 하므로 tar 가 반쯤 쓴 파일을 담지 않는다.
tar -C "$(dirname "$SRC")" --exclude-from="$skip" -czf "$out.part" "$name"
mv "$out.part" "$out"
echo "backup $out ($(du -h "$out" | cut -f1))"
