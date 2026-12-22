#!/usr/bin/env node
// 스토어 이미지를 HTML 템플릿에서 PNG/JPEG 로 만든다.
//   npm run store:render                       모든 언어 × 모든 장 + 피처 그래픽 + 미리보기
//   npm run store:render -- --lang ko,en       일부 언어만
//   npm run store:render -- --slide feed,feature   일부 장만(feature = 피처 그래픽)
//   npm run store:preview                      미리보기 서버만 띄운다(브라우저에서 템플릿을 바로 고쳐 본다)
// 브라우저는 playwright-core 가 받은 Chromium(npx playwright-core install chromium-headless-shell) 또는
// CHROME_PATH 로 지정한 실행 파일을 쓴다.
import { createServer } from "node:http";
import { readFile, mkdir, readdir, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const STORE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(STORE, "..");
// 올릴 이미지. 다른 채널의 썸네일이 들어 있어 공개 저장소에 넣지 않는다(store/out 은 .gitignore).
const OUT = path.join(STORE, "out/play");
const PREVIEW = path.join(STORE, "out"); // 미리보기(저장소에 넣지 않는다)

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const cfg = JSON.parse(await readFile(path.join(STORE, "slides.json"), "utf8"));
const allLangs = (await readdir(path.join(STORE, "locales"))).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();
const langs = opt("lang") ? opt("lang").split(",") : allLangs;
const allSlides = [...cfg.slides.map((s) => s.id), "feature"];
const slides = opt("slide") ? opt("slide").split(",") : allSlides;

// 저장소 루트를 내보내는 작은 정적 서버(fetch 가 file:// 에서 막히므로).
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg" };
const ALLOWED = ["store/", "assets/brand/", "public/icons/"];
const server = createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, "");
  const file = path.join(ROOT, p || "store/preview.html");
  if (!file.startsWith(ROOT) || !(p === "" || ALLOWED.some((a) => p.startsWith(a))) || !existsSync(file) || (await stat(file)).isDirectory()) {
    res.writeHead(404).end("not found");
    return;
  }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
  res.end(await readFile(file));
});
await new Promise((r) => server.listen(Number(opt("port") ?? 0), "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

if (args.includes("--serve")) {
  console.log(`미리보기: ${base}/store/preview.html  (Ctrl+C 로 끝)`);
} else {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const made = [];
  for (const lang of langs) {
    if (!existsSync(path.join(STORE, "captures", lang))) {
      console.warn(`건너뜀 ${lang}: store/captures/${lang} 가 없다(store/capture.sh 로 찍는다)`);
      continue;
    }
    await mkdir(path.join(OUT, lang), { recursive: true });
    for (const id of slides) {
      const feature = id === "feature";
      const size = feature ? cfg.feature : cfg.screenshot;
      const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1 });
      const template = feature ? "feature" : cfg.slides.find((s) => s.id === id).template;
      await page.goto(`${base}/store/template/${template}.html?lang=${lang}&slide=${id}`);
      await page.waitForFunction(() => document.body.dataset.ready, undefined, { timeout: 30000 });
      const state = await page.evaluate(() => [document.body.dataset.ready, document.body.dataset.error]);
      if (state[0] !== "1") throw new Error(`${lang}/${id}: ${state[1]}`);
      const n = feature ? "feature-graphic" : `${String(cfg.slides.findIndex((s) => s.id === id) + 1).padStart(2, "0")}-${id}`;
      // Play: 휴대전화 스크린샷은 JPEG 또는 24비트 PNG, 피처 그래픽은 알파 없는 1024×500. JPEG 로 통일해 용량을 줄인다.
      const file = path.join(OUT, lang, `${n}.jpg`);
      await page.screenshot({ path: file, type: "jpeg", quality: 90 });
      made.push(path.relative(ROOT, file));
      await page.close();
    }
    console.log("done", lang);
  }
  // 언어별 미리보기 한 장(만든 장을 가로로 나란히)과 전체 미리보기.
  await mkdir(PREVIEW, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 400 }, deviceScaleFactor: 1 });
  for (const lang of langs) {
    if (!existsSync(path.join(OUT, lang))) continue;
    await page.goto(`${base}/store/preview.html?sheet=1&lang=${lang}`);
    await page.waitForFunction(() => document.body.dataset.ready === "1", undefined, { timeout: 30000 });
    await page.locator(".sheet").screenshot({ path: path.join(PREVIEW, `preview-${lang}.png`) });
  }
  await browser.close();
  server.close();
  console.log(`${made.length}장 → ${path.relative(ROOT, OUT)}, 미리보기 → ${path.relative(ROOT, PREVIEW)}`);
}
