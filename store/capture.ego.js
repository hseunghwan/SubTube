/* eslint-disable react-hooks/rules-of-hooks -- ego-browser 의 useTaskSpace 는 React 훅이 아니다 */
// 스토어 이미지용 운영 화면 캡처. store/capture.sh 로 돌린다(ego-browser nodejs 에 넣는다).
// 390×844 모바일(DPR 3 → 1170×2532)로 언어마다 5장: 피드(다크), 채널 선택, 검색, 시청 화면, 피드(라이트).
// - 언어·테마는 이 기기 localStorage 로 바꾸고 끝나면 지운다(촬영 전 상태). 채널 선택·구독은 바꾸지 않는다.
// - 계정 아바타는 회색 원으로 가리고, 채널 선택 화면은 화면에서만 '선택한 채널만'을 켜 내 구독 목록이 안 보이게 한다.
// - 검색은 주소의 ?q= 로 연다(서버 검색, 최근 검색어에 저장되지 않는다).
const SPACE = "subtube store captures";
const task = (await listTaskSpaces()).some((x) => x.name === SPACE) ? await useTaskSpace(SPACE) : await createTaskSpace(SPACE, { profileId: globalThis.__PROFILE__ });
const page = task.page("p1");
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
const fs = await import("node:fs");
// ego 의 waitForFunction 은 기기 에뮬레이션(390×844)을 켜면 멈출 때가 있어 evaluate 로 직접 기다린다.
async function until(fn, arg, { timeout = 30000 } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    if (await page.evaluate(`!!(${fn.toString()})(${JSON.stringify(arg ?? null)})`).catch(() => false)) return true;
    if (Date.now() > end) throw new Error(`기다리다 시간 초과: ${fn.toString().slice(0, 80)}`);
    await new Promise((r) => setTimeout(r, 300));
  }
}
const SEARCH = "NASA Mars"; // 1~3년 전 영상까지 나와 서버 검색(옛 영상, 제목·설명)을 보여 준다
const WATCH = "S9K0c4mFcq8"; // Blender Studio Log 34
const BASE = "https://subtube.cycle1223.com";
const OUT = globalThis.__OUT__; // capture.sh 가 넣는다(ego-browser nodejs 는 작업 폴더를 모른다)
const LANGS = globalThis.__LANGS__.split(",");
const HIDE = `.avatar-img{opacity:0!important}.avatar-btn{background:#9e9e9e!important}.avatar-initial{opacity:0!important}.menu-email{display:none!important}`;
async function prep() {
  await page.evaluate((h) => { if (!document.getElementById("store-hide")) { const s = document.createElement("style"); s.id = "store-hide"; s.textContent = h; document.head.appendChild(s); } }, HIDE);
}
async function imgsReady() {
  await until(() => [...document.images].filter(i => { const r = i.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width > 40; }).every(i => i.complete && i.naturalWidth > 0), undefined, { timeout: 20000 }).catch(() => {});
}
// 피드 첫 카드(그날 올라온 영상) 대신 두 번째 카드부터 보이게 한 칸 내린다. 상단 바·탭 줄은 붙어 있다.
async function scrollFeed() {
  await page.evaluate(() => { const c = document.querySelectorAll(".rich-item")[1]; const head = Math.max(...[...document.querySelectorAll(".masthead, .chip-bar")].map(e => e.getBoundingClientRect().bottom)); window.scrollTo(0, c.getBoundingClientRect().top + scrollY - head); });
}
async function shot(lang, name) {
  await prep(); await imgsReady();
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  let r;
  for (let i = 0; i < 3 && !r; i++) r = await page.cdp("Page.captureScreenshot", { format: "png" }, { timeout: 30000 }).catch(() => null);
  if (!r) throw new Error(`${lang}/${name}: 화면을 찍지 못했다`);
  fs.writeFileSync(`${OUT}/${lang}/${name}.png`, Buffer.from(r.data, "base64"));
}
// __ONLY__ 가 있으면 그 화면만 찍는다(예: "watch-dark,search-dark").
const ONLY = globalThis.__ONLY__ ? globalThis.__ONLY__.split(",") : null;
const want = (n) => !ONLY || ONLY.includes(n);
for (const lang of LANGS) {
  fs.mkdirSync(`${OUT}/${lang}`, { recursive: true });
  await page.goto(BASE + "/");
  await page.evaluate((l) => { localStorage.setItem("locale", l); localStorage.setItem("theme", "dark"); sessionStorage.removeItem("q"); }, lang);
  await page.goto(BASE + "/");
  await until(() => document.querySelector(".video-meta") && !("i18nPending" in document.documentElement.dataset), undefined, { timeout: 20000 });
  if (want("feed-dark")) {
    await scrollFeed();
    await shot(lang, "feed-dark");
  }
  if (want("channels-dark")) {
    await page.goto(BASE + "/channels");
    await until(() => document.querySelectorAll(".channel-item").length > 3, undefined, { timeout: 20000 });
    // 내 구독 목록(개인 정보)이 보이지 않게 화면에서만 '선택한 채널만'을 켠다(저장되지 않는 화면 필터).
    await page.evaluate(() => { const b = [...document.querySelectorAll(".picker-bar .chip")][0]; if (b && b.getAttribute("aria-pressed") !== "true") b.click(); });
    await until(() => [...document.querySelectorAll(".channel-item")].every(e => e.classList.contains("on")), undefined, { timeout: 5000 });
    await shot(lang, "channels-dark");
  }
  if (want("search-dark")) {
    // 서버 검색: 고른 채널의 옛 영상까지 제목·설명에서 찾는다. ?q= 로 열면 검색어가 탭에만 남고 최근 검색어에 저장되지 않는다.
    await page.goto(BASE + "/?q=" + encodeURIComponent(SEARCH));
    await until(() => document.querySelector(".query-row") && document.querySelectorAll(".rich-item .video-meta").length > 3, undefined, { timeout: 30000 });
    await shot(lang, "search-dark");
    await page.evaluate(() => sessionStorage.removeItem("q"));
  }
  if (want("watch-dark")) {
    await page.goto(BASE + "/watch?v=" + WATCH);
    await until(() => document.querySelector(".wm-title, .watch-title")?.textContent.trim(), undefined, { timeout: 60000 });
    // YouTube 플레이어 문구를 그 언어로(그 언어 브라우저에서 보는 것과 같게): 임베드 주소에 hl 을 붙인다.
    await until(() => document.querySelector("iframe[src*='youtube.com/embed']"), undefined, { timeout: 15000 });
    await page.evaluate((l) => new Promise((res) => { const f = document.querySelector("iframe[src*='youtube.com/embed']"); f.addEventListener("load", () => setTimeout(res, 2500), { once: true }); setTimeout(res, 9000); f.src = f.src.replace(/&hl=[^&]*/, "").replace("autoplay=1", "autoplay=0") + "&hl=" + l; }), lang);
    await shot(lang, "watch-dark");
  }
  if (want("mini-dark")) {
    // 작은 창(미니 플레이어): 피드에서 영상을 열었다가 뒤로 가면 화면 아래에 미니 플레이어가 남는다.
    await page.evaluate(() => sessionStorage.removeItem("q"));
    await page.goto(BASE + "/");
    await until(() => document.querySelectorAll(".rich-item .video-meta").length > 3, undefined, { timeout: 30000 });
    await page.evaluate((id) => { const a = document.querySelector(`.rich-item a[href*="${id}"]`) || document.querySelectorAll(".rich-item a.thumb")[1]; a.click(); }, WATCH);
    await until(() => location.pathname === "/watch" && document.querySelector(".wm-title, .watch-title"), undefined, { timeout: 30000 });
    await new Promise((r) => setTimeout(r, 2500));
    await page.evaluate(() => history.back());
    await until(() => location.pathname === "/" && document.querySelector(".mp-mini"), undefined, { timeout: 30000 });
    // 미니 플레이어를 음소거로 재생한다(소리 없음). 앱은 미니 플레이어가 재생 중이면 피드 미리 재생을 멈춘다.
    const yt = (func) => page.evaluate((f) => document.querySelector(".mp-mini iframe")?.contentWindow.postMessage(JSON.stringify({ event: "command", func: f, args: [] }), "*"), func);
    await yt("mute");
    await yt("playVideo");
    await until(() => !!document.querySelector(".mp-mini [aria-label] svg") && [...document.querySelectorAll(".mp-mini button")].some((b) => /pause|일시정지|一時停止|暫停|暂停|Pausar|Pause|Jeda|Tạm dừng|หยุด/i.test(b.getAttribute("aria-label") || "")), undefined, { timeout: 20000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 2500));
    await shot(lang, "mini-dark");
    await yt("pauseVideo");
    await page.evaluate(() => document.querySelector(".mp-mini .mp-close, .mp-mini button[aria-label]:last-of-type")?.click());
  }
  if (want("feed-light")) {
    await page.evaluate(() => { localStorage.setItem("theme", "light"); sessionStorage.removeItem("q"); });
    await page.goto(BASE + "/");
    await until(() => document.querySelector(".video-meta"), undefined, { timeout: 20000 });
    await scrollFeed();
    await shot(lang, "feed-light");
  }
  console.log("done", lang);
}

// 끝나면 언어·테마 저장값을 촬영 전(없음)으로 되돌린다. 채널 선택은 바꾸지 않았다.
await page.evaluate(() => { localStorage.removeItem("locale"); localStorage.removeItem("theme"); sessionStorage.removeItem("q"); });
console.log("restored", await page.evaluate(() => JSON.stringify(Object.keys(localStorage))));

await task.finish({ keep: [] });
