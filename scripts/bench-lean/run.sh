#!/bin/bash
# run.sh <variant> <datadir> <mix> <secs> <conns...>: start a fresh server, measure startup, idle, then each concurrency level.
V=$1; D=$2; MIX=$3; SECS=$4; shift 4; PORT=3418; OUT=~/bench/results/$V-$MIX-$(date +%H%M%S); mkdir -p $OUT
CH=""; [ $V != node ] && CH=/_next/static/chunks/$(ls ~/app/.next/static/chunks | grep "js$" | head -1)
sync; echo 3 | sudo tee /proc/sys/vm/drop_caches >/dev/null
T0=$(date +%s.%N); ~/bench/start.sh $V $PORT $D > $OUT/server.log 2>&1 & 
until curl -s -o /dev/null http://127.0.0.1:$PORT/api/status; do sleep 0.05; done
PID=$(pgrep -f "start.sh|next-server|server.js|server.mjs" -n); PID=$(ss -ltnp | grep ":$PORT " | grep -o "pid=[0-9]*" | cut -d= -f2)
echo "{\"variant\":\"$V\",\"ready_s\":$(awk -v a=$(date +%s.%N) -v b=$T0 "BEGIN{printf \"%.2f\", a-b}"),\"rss_ready_mb\":$(( $(ps -o rss= -p $PID) / 1024 ))}" | tee $OUT/startup.json
sleep 20; echo "{\"rss_idle20s_mb\":$(( $(ps -o rss= -p $PID) / 1024 ))}" | tee -a $OUT/startup.json
for C in "$@"; do
  pidstat -h -r -u -p $PID 1 > $OUT/pidstat-c$C.txt & PS=$!
  vmstat 1 > $OUT/vmstat-c$C.txt & VS=$!
  (cd ~/bench && exec node load.mjs http://127.0.0.1:$PORT $D/cookies.json $C $SECS "$CH" $MIX > $OUT/load-c$C.json) & LG=$!
  sleep 2; LGP=$(pgrep -f "load.mjs" -n); pidstat -h -u -p $LGP 1 > $OUT/pidstat-lg-c$C.txt & PL=$!
  wait $LG; cat $OUT/load-c$C.json; kill $PS $VS $PL
  awk "!/^#/ && NF>8 {c+=\$8; n++} END{printf \"{\\\"loadgen_cpu_avg\\\":%.0f}\\n\", c/n}" $OUT/pidstat-lg-c$C.txt
  awk -v c=$C "!/^#/ && NF>10 {cpu+=\$8; n++; if(\$8>mc)mc=\$8; if(\$13/1024>mr)mr=\$13/1024; lr=\$13/1024} END{printf \"{\\\"conns\\\":%d,\\\"cpu_avg\\\":%.0f,\\\"cpu_max\\\":%.0f,\\\"rss_max_mb\\\":%.0f,\\\"rss_end_mb\\\":%.0f}\n\", c, cpu/n, mc, mr, lr}" $OUT/pidstat-c$C.txt | tee $OUT/proc-c$C.json
  awk "\$1 ~ /^[0-9]+\$/ {if(\$3>ms)ms=\$3; si+=\$7; so+=\$8; st+=\$17; n++} END{printf \"{\\\"swap_max_mb\\\":%d,\\\"si_kb\\\":%d,\\\"so_kb\\\":%d,\\\"steal_avg\\\":%.0f}\n\", ms/1024, si, so, st/n}" $OUT/vmstat-c$C.txt | tee $OUT/vm-c$C.json
done
kill -USR2 $PID; sleep 1; grep fake-upstream $OUT/server.log | tail -1; grep -c "\[feed\]" $OUT/server.log
kill $PID; wait 2>/dev/null; echo OUT=$OUT
