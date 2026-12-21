// SubTube 앱 화면 녹화. ego-browser 로 운영 사이트를 휴대폰 크기(412x892)로 열고 장면별 프레임을 저장한다.
//   ego-browser nodejs < scripts/promo-video/record.mjs
// ego-browser nodejs 에는 셸 환경 변수가 넘어가지 않는다. 저장 위치 등은 아래 상수를 고친다.
// - ego-lite 의 녹화용 프로필(PROFILE)만 쓴다. 로그인돼 있어야 한다.
// - 채널 선택 장면은 '모두 해제' 후 차례로 체크한다. 계정의 채널 선택 상태가 바뀐다.
// - 결과: channels/ feed/ watch/ 아래 f*.jpg 와 frames.json([파일, ms]). render.mjs 가 읽는다.
import fs from "node:fs";
import path from "node:path";

const OUT = "/tmp/subtube-promo/rec";
const SITE = "https://subtube.cycle1223.com";
const PROFILE = "Profile 1";
const PICK = [2, 3, 5, 6, 7]; // 채널 목록에서 차례로 체크할 체크박스 순서(0부터)
const PLAY = "S9K0c4mFcq8"; // 재생 장면에서 누를 영상 ID(피드 첫 화면에 있어야 한다)

const SPACE = "subtube promo video";
const task = await createTaskSpace(SPACE, { profileId: PROFILE }).catch(() => useTaskSpace(SPACE));
const page = task.page("p1");
const mobile = async () => {
  await page.cdp("Emulation.setDeviceMetricsOverride", { width: 412, height: 892, deviceScaleFactor: 2, mobile: true });
  await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
};

// CDP screencast 로 바뀐 화면만 받는다. 긴 page.evaluate 를 await 하는 동안은 이벤트를 못 읽으니 페이지 안 작업은 기다리지 않는다.
function startCast(name) {
  const dir = path.join(OUT, name);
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
    console.log(name, log.length, "frames");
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
const center = (sel, i = 0) => page.evaluate(({ sel, i }) => {
  const r = document.querySelectorAll(sel)[i].getClientRects()[0];
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}, { sel, i });

// 1. 채널 고르기
await mobile();
await page.goto(`${SITE}/channels`);
await page.waitForTimeout(2500);
await page.click('loc=role:button[name="모두 해제"]');
await page.waitForTimeout(2000);
let stop = startCast("channels");
await page.waitForTimeout(1200);
for (const i of PICK) {
  const c = await center("input[type=checkbox]", i);
  await ripple(c.x, c.y);
  await page.mouse.click(c.x, c.y);
  await page.waitForTimeout(650);
}
await page.waitForTimeout(1300);
await stop();

// 2. 피드 스크롤과 미리보기 자동재생
await mobile();
await page.goto(`${SITE}/`);
await page.waitForTimeout(4500);
await page.evaluate(() => window.scrollTo(0, 0)); // 앞 장면의 스크롤 위치가 복원되므로 맨 위로 되돌린다
await page.waitForTimeout(2000);
stop = startCast("feed");
await page.waitForTimeout(2500);
await page.evaluate(() => { const end = performance.now() + 5000; const step = () => { window.scrollBy(0, 4); if (performance.now() < end) requestAnimationFrame(step); }; requestAnimationFrame(step); return 1; });
await page.waitForTimeout(8500);
await stop();

// 3. 재생 화면 → 뒤로 가기 → 미니 플레이어
await mobile();
await page.goto(`${SITE}/`);
await page.waitForTimeout(4500);
await page.evaluate(() => window.scrollTo(0, 0)); // 앞 장면의 스크롤 위치가 복원되므로 맨 위로 되돌린다
await page.waitForTimeout(2000);
stop = startCast("watch");
await page.waitForTimeout(1500);
const sel = `a[href="/watch?v=${PLAY}"][title]`;
const c = await center(sel);
await ripple(c.x, c.y);
await page.click(`loc=css:${sel}`);
await page.waitForTimeout(8000);
await page.evaluate(() => history.back());
await page.waitForTimeout(5000);
await stop();

await page.cdp("Emulation.clearDeviceMetricsOverride");
