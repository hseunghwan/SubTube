// Mixed load: one "visit" = landing shell + status + first feed page + older page + watch page + channels + a static chunk.
import autocannon from "autocannon";
import { readFileSync } from "node:fs";
const [base, cookiesFile, conns = "10", secs = "30", chunk = "", mix = "mixed"] = process.argv.slice(2);
const cookies = JSON.parse(readFileSync(cookiesFile, "utf8"));
const pick = () => cookies[Math.floor(Math.random() * cookies.length)];
const routes = {
  mixed: [
    ["/", 2], ["/api/status", 3], ["/api/feed?kind=video&shorts=0", 3],
    ["/api/feed?kind=video&shorts=0&cursor=" + encodeURIComponent("2026-09-01T00:00:00.000Z|zzz"), 1],
    ["/watch?v=dQw4w9WgXcQ", 1], ["/api/channels", 1], [chunk, 2],
  ].filter(([p]) => p),
  feed: [["/api/feed?kind=video&shorts=0", 1]],
  deep: [["/api/feed?kind=video&shorts=0&cursor=" + encodeURIComponent("2026-06-01T00:00:00.000Z|zzz"), 1]],
  shell: [["/", 1]],
  status: [["/api/status", 1]],
};
const bag = routes[mix].flatMap(([p, w]) => Array(w).fill(p));
const inst = autocannon({
  url: base, connections: +conns, duration: +secs, timeout: 30,
  requests: [{ setupRequest: (r) => ({ ...r, method: "GET", path: bag[Math.floor(Math.random() * bag.length)], headers: { cookie: `sf_session=${pick()}`, "accept-encoding": "gzip" } }) }],
});
inst.on("done", (r) => {
  const s = { mix, conns: +conns, secs: +secs, rps: Math.round(r.requests.average), p50: r.latency.p50, p90: r.latency.p90, p99: r.latency.p99, max: r.latency.max, errors: r.errors, timeouts: r.timeouts, non2xx: r.non2xx, total: r.requests.total, kbps: Math.round(r.throughput.average / 1024) };
  console.log(JSON.stringify(s));
});
