// subtube service worker: 앱 셸만 캐시한다. API 응답과 YouTube 리소스는 캐시하지 않는다.
const VERSION = "subtube-v7"; // 아이콘이나 offline.html 을 바꾸면 올린다 (/icons/ 는 캐시 우선, 설치 때 SHELL 을 새로 받는다)
const SHELL = ["/", "/channels", "/offline.html", "/icons/icon-192.png", "/icons/logo.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // 데이터는 항상 네트워크

  // 정적 빌드 산출물: 캐시 우선 (파일명에 해시가 있어 안전)
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          // 아이콘은 이름이 그대로라 HTTP 캐시의 예전 파일을 쓰지 않게 서버에 다시 확인한다.
          fetch(url.pathname.startsWith("/icons/") ? new Request(req, { cache: "no-cache" }) : req).then((res) => {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
            return res;
          }),
      ),
    );
    return;
  }

  // 공유받은 글이 주소에 들어 있으므로 캐시에 남기지 않는다.
  if (url.pathname === "/share") {
    if (req.mode === "navigate") event.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
    return;
  }

  // 페이지 이동: 네트워크 우선, 실패하면 캐시된 셸 → 오프라인 페이지
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
          return res;
        })
        .catch(async () => (await caches.match(req)) || (await caches.match("/offline.html"))),
    );
  }
});
