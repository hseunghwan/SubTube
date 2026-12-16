import json, re, sys, statistics as st
rows = {}
for f in sys.argv[1:]:
    for line in open(f):
        objs = [json.loads(m) for m in re.findall(r"\{[^{}]*\}", line) if not m.startswith('{"rss"') and '"calls' not in m]
        d = {}
        for o in objs: d.update(o)
        if "rps" not in d: continue
        k = (d["variant"], d["mix"])
        cpu_ms = d["cpu_avg"] / 100 * d["secs"] / d["total"] * 1000
        rows.setdefault(k, []).append((d["rps"], cpu_ms, d["p50"], d["p99"], d["rss_max_mb"], d["rss_ready_mb"], d["ready_s"], d["non2xx"], d["errors"]))
print(f"{'variant':10} {'mix':7} {'n':>2} {'rps med (range)':>18} {'cpu ms/req med (range)':>24} {'p50':>5} {'p99':>6} {'rss ready':>9} {'rss max':>8} {'ready s':>7} {'non2xx+err':>10}")
for (v, m), r in sorted(rows.items()):
    col = lambda i: [x[i] for x in r]
    rng = lambda i, f="{:.0f}": f"{f.format(st.median(col(i)))} ({f.format(min(col(i)))}-{f.format(max(col(i)))})"
    print(f"{v:10} {m:7} {len(r):>2} {rng(0):>18} {rng(1,'{:.1f}'):>24} {st.median(col(2)):>5.0f} {st.median(col(3)):>6.0f} {st.median(col(5)):>9.0f} {st.median(col(4)):>8.0f} {st.median(col(6)):>7.1f} {sum(col(7))+sum(col(8)):>10}")
