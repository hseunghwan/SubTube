// SubTube 앱 화면 녹화. ego-browser 로 운영 사이트를 휴대폰 크기(412x892)로 열고 언어별·장면별 프레임을 저장한다.
//   ego-browser nodejs < scripts/promo-video/record.mjs
// ego-browser nodejs 에는 셸 환경 변수가 넘어가지 않는다. 저장 위치·언어 등은 아래 상수를 고친다.
// - ego-lite 의 녹화용 프로필(PROFILE)만 쓴다. 로그인돼 있어야 한다.
// - 언어는 계정 메뉴의 언어 선택과 같은 저장값(localStorage "locale")으로 바꾸고, 끝나면 지워 '기기 설정 따르기'로 되돌린다.
//   테마도 녹화 동안만 어둡게 두고 원래 값으로 되돌린다.
// - 채널 선택·구독은 바꾸지 않는다. 채널 장면은 화면 안 검색만 쓴다.
// - 아바타·이메일과 내 구독 채널(직접 추가하지 않은 채널) 줄은 화면에서만 가린다.
// - 결과: OUT/<언어>/{channels,feed,watch}/ 아래 f*.jpg 와 frames.json([파일, ms]). render.mjs 가 읽는다.
import fs from "node:fs";
import path from "node:path";

const OUT = "/tmp/subtube-promo/rec";
const SITE = "https://subtube.cycle1223.com";
const PROFILE = "Profile 1";
const LANGS = ["ko", "en", "ja", "zh-TW", "zh-CN", "pt-BR", "es-419", "id", "de", "fr", "vi", "th"];
const SEARCH = "dev"; // 채널 장면에서 검색창에 칠 글자
const PLAY = "S9K0c4mFcq8"; // 재생 장면에서 누를 영상 ID(피드 첫 화면에 있어야 한다)
const HIDE = `.avatar-img,.avatar-initial{opacity:0!important}.avatar-btn{background:#9e9e9e!important}.menu-email,.menu-name{display:none!important}
.channel-item:not(:has(.extra-badge)){display:none!important}`;

const SPACE = "subtube promo video";
const task = await createTaskSpace(SPACE, { profileId: PROFILE }).catch(() => useTaskSpace(SPACE));
const page = task.page("p1");
const mobile = async () => {
  await page.cdp("Emulation.setDeviceMetricsOverride", { width: 412, height: 892, deviceScaleFactor: 2, mobile: true });
  await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
};

// CDP screencast 로 바뀐 화면만 받는다. 긴 page.evaluate 를 await 하는 동안은 이벤트를 못 읽으니 페이지 안 작업은 기다리지 않는다.
function startCast(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  let on = true;
  const log = [];
  const loop = (async () => {
    await mobile(); // 이동 중에 에뮬레이션이 풀리면 창 전체 크기로 찍히므로 장면마다 다시 건다
    await page.events(); // 앞 장면에서 남은 프레임 이벤트를 버린다
    await page.cdp("Page.startScreencast", { format: "jpeg", quality: 88, everyNthFrame: 1 });
    while (on) {
      for (const e of await page.events()) {
        if (e.method !== "Page.screencastFrame") continue;
        if (e.params.metadata.deviceWidth !== 412) throw new Error(`폭이 412가 아닌 프레임: ${e.params.metadata.deviceWidth}`);
        const f = `f${String(log.length).padStart(5, "0")}.jpg`;
        fs.writeFileSync(path.join(dir, f), Buffer.from(e.params.data, "base64"));
        log.push([f, Math.round(e.params.metadata.timestamp * 1000)]);
        page.cdp("Page.screencastFrameAck", { sessionId: e.params.sessionId }).catch(() => {});
      }
      await new Promise((r) => setTimeout(r, 15));
    }
    await page.cdp("Page.stopScreencast").catch(() => {});
  })();
  return async () => {
    on = false;
    await loop;
    const b = log.length ? log[0][1] : 0;
    fs.writeFileSync(path.join(dir, "frames.json"), JSON.stringify(log.map(([f, t]) => [f, t - b])));
    return log.length;
  };
}

// 누른 자리에 흰 원을 잠깐 띄운다.
async function ripple(x, y) {
  await page.evaluate(({ x, y }) => {
    const d = document.createElement("div");
    d.style.cssText = `position:fixed;left:${x - 28}px;top:${y - 28}px;width:56px;height:56px;border-radius:50%;background:rgba(255,255,255,.45);border:2px solid rgba(255,255,255,.9);z-index:2147483647;pointer-events:none;transition:transform .45s ease-out,opacity .45s ease-out;transform:scale(.6)`;
    document.body.appendChild(d);
    requestAnimationFrame(() => { d.style.transform = "scale(1.1)"; });
    setTimeout(() => { d.style.opacity = "0"; }, 350);
    setTimeout(() => d.remove(), 900);
  }, { x, y });
  await page.waitForTimeout(200);
}
// 손가락 자국: 터치하는 동안 흰 원이 손가락을 따라간다.
async function showTouches() {
  await page.evaluate(() => {
    if (window.__promoTouch) return;
    window.__promoTouch = true;
    const d = document.createElement("div");
    d.style.cssText = "position:fixed;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:rgba(255,255,255,.45);border:2px solid rgba(255,255,255,.9);z-index:2147483647;pointer-events:none;opacity:0;transition:opacity .25s";
    document.body.appendChild(d);
    const at = (e) => { const t = e.touches[0]; if (t) { d.style.left = t.clientX + "px"; d.style.top = t.clientY + "px"; } };
    addEventListener("touchstart", (e) => { at(e); d.style.opacity = "1"; }, { capture: true, passive: true });
    addEventListener("touchmove", at, { capture: true, passive: true });
    addEventListener("touchend", () => { d.style.opacity = "0"; }, { capture: true, passive: true });
  });
}

// CDP 터치로 sel 가운데에서 아래로 dy 만큼 ms 동안 끈다.
async function swipeDown(sel, dy, ms) {
  await showTouches();
  const c = await center(sel);
  const steps = 24;
  const pt = (y) => [{ x: c.x, y, radiusX: 8, radiusY: 8, force: 1, id: 1 }];
  await page.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(c.y) });
  await page.waitForTimeout(120);
  for (let i = 1; i <= steps; i++) {
    const e = 1 - Math.pow(1 - i / steps, 2);
    await page.cdp("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(c.y + dy * e) });
    await page.waitForTimeout(ms / steps);
  }
  await page.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

const center = (sel, i = 0) => page.evaluate(({ sel, i }) => {
  const r = document.querySelectorAll(sel)[i].getClientRects()[0];
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}, { sel, i });

async function open(url, ready) {
  await mobile();
  await page.goto(SITE + url);
  await page.waitForFunction(ready, undefined, { timeout: 25000 });
  await page.evaluate((css) => {
    if (document.getElementById("promo-hide")) return;
    const s = document.createElement("style");
    s.id = "promo-hide";
    s.textContent = css;
    document.head.appendChild(s);
  }, HIDE);
  await page.evaluate(() => window.scrollTo(0, 0)); // 앞 장면의 스크롤 위치가 복원되므로 맨 위로 되돌린다
  await page.waitForTimeout(3500); // 썸네일·미리보기 자동재생이 자리 잡을 때까지
}
const feedReady = () => document.querySelector(".video-meta") && !("i18nPending" in document.documentElement.dataset);

await mobile();
await page.goto(SITE + "/");
const saved = await page.evaluate(() => ({ locale: localStorage.getItem("locale"), theme: localStorage.getItem("theme") }));
console.log("before", JSON.stringify(saved));

try {
  for (const lang of LANGS) {
    await page.evaluate((l) => { localStorage.setItem("locale", l); localStorage.setItem("theme", "dark"); sessionStorage.removeItem("q"); }, lang);
    const dir = (name) => path.join(OUT, lang, name);
    const counts = [];

    // 1. 채널 고르기: 검색창에 글자를 쳐서 목록을 좁혔다가 지운다(선택은 바꾸지 않는다)
    await open("/channels", () => document.querySelectorAll(".channel-item").length > 3 && !("i18nPending" in document.documentElement.dataset));
    let stop = startCast(dir("channels"));
    await page.waitForTimeout(1200);
    const s = await center(".picker-bar:not(.add-channel) input.search");
    await ripple(s.x, s.y);
    await page.click("loc=css:.picker-bar:not(.add-channel) input.search");
    for (const ch of SEARCH) { await page.keyboard.type(ch); await page.waitForTimeout(260); }
    await page.waitForTimeout(1600);
    for (let i = 0; i < SEARCH.length; i++) { await page.keyboard.press("Backspace"); await page.waitForTimeout(120); }
    await page.evaluate(() => document.activeElement?.blur());
    await page.waitForTimeout(1800);
    counts.push(await stop());

    // 2. 피드 스크롤과 미리보기 자동재생
    await open("/", feedReady);
    stop = startCast(dir("feed"));
    await page.waitForTimeout(2500);
    await page.evaluate(() => { const end = performance.now() + 5000; const step = () => { window.scrollBy(0, 4); if (performance.now() < end) requestAnimationFrame(step); }; requestAnimationFrame(step); return 1; });
    await page.waitForTimeout(8500);
    counts.push(await stop());

    // 3. 재생 화면 → 제목 영역 쓸어내리기 → 미니 플레이어
    await open("/", feedReady);
    stop = startCast(dir("watch"));
    await page.waitForTimeout(1500);
    const sel = `a[href="/watch?v=${PLAY}"][title]`;
    const c = await center(sel);
    await ripple(c.x, c.y);
    await page.click(`loc=css:${sel}`);
    await page.waitForTimeout(7000);
    await swipeDown(".wm-title", 400, 520); // 제목 영역을 쓸어내려 미니 플레이어로
    await page.waitForTimeout(5000);
    counts.push(await stop());
    console.log(lang, counts.join(" "));
  }
} finally {
  // 언어는 '기기 설정 따르기'(저장값 없음)로, 테마는 녹화 전 값으로 되돌린다.
  await page.evaluate((v) => {
    localStorage.removeItem("locale");
    if (v.theme) localStorage.setItem("theme", v.theme); else localStorage.removeItem("theme");
    sessionStorage.removeItem("q");
  }, saved);
  console.log("after", JSON.stringify(await page.evaluate(() => ({ locale: localStorage.getItem("locale"), theme: localStorage.getItem("theme") }))));
  await page.cdp("Emulation.clearDeviceMetricsOverride");
}
