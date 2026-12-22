#!/usr/bin/env bash
# 운영 사이트(subtube.cycle1223.com) 화면을 ego-lite 로 찍어 store/captures/<언어>/ 에 둔다.
#   store/capture.sh                 모든 언어
#   store/capture.sh ko,en           일부 언어
#   SUBTUBE_CAPTURE_ONLY=watch-dark,search-dark store/capture.sh   일부 화면만
# ego-lite 프로필 이름은 SUBTUBE_EGO_PROFILE(기본 "hyunsh.cycle")로 고른다. 그 프로필이 SubTube 에 로그인돼 있어야 한다.
set -euo pipefail
cd "$(dirname "$0")"
langs=${1:-$(ls locales | sed 's/\.json$//' | paste -sd, -)}
profile_name=${SUBTUBE_EGO_PROFILE:-hyunsh.cycle}
q() { node -p 'JSON.stringify(process.argv[1])' "$1"; }
profile_id=$(ego-browser nodejs <<<"console.log((await profiles()).find(p => p.name === $(q "$profile_name"))?.id ?? '')" 2>&1 | awk '!/^\[/ && NF && !f {print; f=1}')
[[ -n $profile_id ]] || { echo "ego-lite 프로필 '$profile_name' 이 없습니다" >&2; exit 1; }
{
  printf 'globalThis.__OUT__=%s;globalThis.__LANGS__=%s;globalThis.__PROFILE__=%s;globalThis.__ONLY__=%s;\n' "$(q "$PWD/captures")" "$(q "$langs")" "$(q "$profile_id")" "$(q "${SUBTUBE_CAPTURE_ONLY:-}")"
  cat capture.ego.js
} | ego-browser nodejs
