// Replaces network calls to YouTube RSS / Data API / OAuth with synthetic responses and a fixed latency.
// Counts calls per endpoint; GET http://<app>/__never is not used. Counts are printed on SIGUSR2 and exit.
const real = globalThis.fetch;
const RSS_MS = +(process.env.FAKE_RSS_MS ?? 60), API_MS = +(process.env.FAKE_API_MS ?? 100);
const counts = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DAY = 86400e3, NOW = Date.UTC(2026, 11, 15);
const vid = (c, n) => (c.slice(7, 12) + "v" + n).padEnd(11, "_").slice(0, 11);
const at = (c, n) => new Date(NOW - n * DAY * (1 + (c.charCodeAt(10) % 3))).toISOString();
function rss(c) {
  const e = Array.from({ length: 15 }, (_, n) => `<entry><yt:videoId>${vid(c, n)}</yt:videoId><title>Video ${n} of ${c}</title><link rel="alternate" href="https://www.youtube.com/watch?v=${vid(c, n)}"/><author><name>Ch ${c.slice(-6)}</name></author><published>${at(c, n)}</published><media:group><media:thumbnail url="https://i.ytimg.com/vi/x/hqdefault.jpg"/><media:description>${"Description text. ".repeat(20)}</media:description><media:community><media:statistics views="${1000 + n}"/></media:community></media:group></entry>`).join("");
  return `<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom"><title>Ch ${c}</title><author><name>Ch ${c.slice(-6)}</name></author>${e}</feed>`;
}
function playlistItems(u) {
  const pl = u.searchParams.get("playlistId"), c = "UC" + pl.slice(4);
  const page = +(u.searchParams.get("pageToken")?.slice(1) ?? 0);
  const items = Array.from({ length: 50 }, (_, i) => { const n = page * 50 + i; return { snippet: { title: `Video ${n}`, description: "Description text. ".repeat(20), channelTitle: "Ch" }, contentDetails: { videoId: vid(c, n), videoPublishedAt: at(c, n) } }; });
  return { items, ...(page < 5 ? { nextPageToken: "p" + (page + 1) } : {}) };
}
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" ? input : input.url ?? String(input));
  let kind = null, body;
  if (url.hostname === "www.youtube.com" && url.pathname === "/feeds/videos.xml") { kind = "rss"; await sleep(RSS_MS); body = rss(url.searchParams.get("channel_id")); }
  else if (url.hostname === "www.googleapis.com" && url.pathname.startsWith("/youtube/v3/")) {
    kind = url.pathname.slice(12); await sleep(API_MS);
    if (kind === "playlistItems" && url.searchParams.get("videoId")) body = { items: [] };
    else if (kind === "playlistItems") body = playlistItems(url);
    else if (kind === "playlists") body = { items: Array.from({ length: 20 }, (_, i) => ({ id: `PLbench${i}`, snippet: { title: `List ${i}` }, status: { privacyStatus: "private" }, contentDetails: { itemCount: i } })) };
    else if (kind === "videos/getRating") body = { items: [{ videoId: url.searchParams.get("id"), rating: "none" }] };
    else if (kind === "commentThreads") body = { items: [] };
    else if (kind === "videos") body = { items: (url.searchParams.get("id") ?? "").split(",").map((id) => ({ id, contentDetails: { duration: "PT10M3S" }, statistics: { viewCount: "12345" }, snippet: { liveBroadcastContent: "none" } })) };
    else if (kind === "channels") body = { items: [{ id: "UCme", snippet: { title: "me", thumbnails: { default: { url: "https://yt3.ggpht.com/me" } } } }] };
    else body = { items: [] };
  } else if (url.hostname === "oauth2.googleapis.com") {
    kind = "oauth"; await sleep(API_MS);
    // 인가 코드 교환이면 고정 사용자(sub 100000000000)의 id_token 을 준다(서명은 검사하지 않는다).
    const claims = { sub: "100000000000", email: "u0@example.com", email_verified: true, aud: process.env.GOOGLE_CLIENT_ID };
    const idToken = ["e30", Buffer.from(JSON.stringify(claims)).toString("base64url"), "sig"].join(".");
    body = { access_token: "fake", expires_in: 3600, refresh_token: "fake-refresh", scope: "openid email https://www.googleapis.com/auth/youtube.readonly", id_token: idToken };
  }
  else if (/sentry|ingest/.test(url.hostname)) { kind = "sentry"; body = {}; }
  if (!kind) return real(input, init);
  counts[kind] = (counts[kind] ?? 0) + 1;
  const isXml = typeof body === "string";
  return new Response(isXml ? body : JSON.stringify(body), { status: 200, headers: { "content-type": isXml ? "application/atom+xml" : "application/json" } });
};
const dump = () => console.log("[fake-upstream] calls " + JSON.stringify(counts));
process.on("SIGUSR2", dump);
setInterval(dump, 60_000).unref();
