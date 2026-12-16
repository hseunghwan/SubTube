#!/bin/bash
# start.sh <next|standalone|node> <port> <datadir>
export NODE_ENV=production GOOGLE_CLIENT_ID=bench GOOGLE_CLIENT_SECRET=bench SUBTUBE_BASE_URL=http://127.0.0.1:$2 SUBTUBE_ALLOWED_EMAILS="*" SUBTUBE_DATA_DIR=$3 SUBTUBE_TOKEN_KEY=$( [ -f $3/.bench-key ] || openssl rand -base64 32 > $3/.bench-key; cat $3/.bench-key ) NODE_OPTIONS="--import=$HOME/bench/fake-upstream.mjs ${EXTRA_NODE_OPTIONS:-}"
case $1 in
  next) cd ~/app && exec node node_modules/next/dist/bin/next start -H 127.0.0.1 -p $2 ;;
  sa-nodsn|sa-dsn) cd ~/$1 && PORT=$2 HOSTNAME=127.0.0.1 exec node server.js ;;
  node) PORT=$2 exec node ~/proto-node/server.mjs ;;
  go) GOMAXPROCS=${GOMAXPROCS:-1} PORT=$2 DATA_DIR=$3 RSS_BASE=http://127.0.0.1:3500 API_BASE=http://127.0.0.1:3500 exec ~/proto-go/api-linux-amd64 ;;
esac
