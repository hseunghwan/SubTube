// SubTube 홍보 영상 렌더러.
//   node render.mjs [--lang ko,en,...] [--format landscape,portrait] [--capture DIR] [--out DIR] [--fps 30]
//   node render.mjs --still 12.5 --lang en --format portrait   # 한 프레임만 PNG 로 (확인용)
// composition.html 을 헤드리스 Chromium 으로 열어 프레임마다 캡처하고 ffmpeg 로 H.264 MP4 를 만든다.
// --capture 는 record.mjs 가 만든 녹화 폴더(<언어>/{channels,feed,watch}/ 아래 f*.jpg 와 frames.json).
// 그 언어 녹화가 없으면 멈춘다(다른 언어 UI 화면이 섞이지 않게).
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const here = fileURLToPath(new URL(".", import.meta.url));
const { values: o } = parseArgs({
  options: {
    lang: { type: "string" },
    format: { type: "string", default: "landscape,portrait" },
    capture: { type: "string", default: process.env.PROMO_CAPTURE_DIR || "/tmp/subtube-promo/rec" },
    out: { type: "string", default: process.env.PROMO_OUT_DIR || "/tmp/subtube-promo/out" },
    fps: { type: "string", default: "30" },
    still: { type: "string" },
  },
});
const langs = (o.lang || readdirSync(join(here, "copy")).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).join(",")).split(",");
const formats = o.format.split(",");
const fps = Number(o.fps);
const SIZE = { landscape: [1920, 1080], portrait: [1080, 1920] };
mkdirSync(o.out, { recursive: true });

function clipsFor(lang) {
  const clips = {};
  for (const name of ["channels", "feed", "watch"]) {
    const dir = resolve(o.capture, lang, name);
    clips[name] = { base: pathToFileURL(dir).href + "/", frames: JSON.parse(readFileSync(join(dir, "frames.json"), "utf8")) };
  }
  return clips;
}
// 워드마크 SVG 를 그대로 넣는다. <img> 로는 currentColor 가 흰색이 되지 않는다.
const wordmark = readFileSync(join(here, "../../assets/brand/wordmark/subtube-wordmark.svg"), "utf8")
  .replace(/^<\?xml[^>]*>/, "").replace(/ width="[^"]*" height="[^"]*"/, "");

const browser = await chromium.launch({ args: ["--allow-file-access-from-files"] });
try {
  for (const lang of langs) {
    const clips = clipsFor(lang);
    const copy = JSON.parse(readFileSync(join(here, "copy", `${lang}.json`), "utf8"));
    for (const format of formats) {
      const [w, h] = SIZE[format];
      const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
      await page.goto(pathToFileURL(join(here, "composition.html")).href);
      await page.evaluate(() => document.fonts.ready);
      const { duration } = await page.evaluate((a) => window.setup(a), { copy, format, clips, wordmark });

      if (o.still) {
        await page.evaluate((t) => window.seek(t), Number(o.still));
        const file = join(o.out, `still-${lang}-${format}-${o.still}.png`);
        await page.screenshot({ path: file });
        console.log(file);
        await page.close();
        continue;
      }

      const file = join(o.out, `subtube-promo-${lang}-${format}.mp4`);
      const ff = spawn("ffmpeg", ["-loglevel", "error", "-y",
        "-f", "image2pipe", "-framerate", String(fps), "-i", "-",
        "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
        "-map", "0:v", "-map", "1:a", "-shortest",
        "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(fps),
        "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", file], { stdio: ["pipe", "inherit", "inherit"] });
      const done = new Promise((res, rej) => ff.on("close", (c) => (c ? rej(new Error(`ffmpeg ${c}`)) : res())));
      const total = Math.round(duration * fps);
      const t0 = Date.now();
      for (let i = 0; i < total; i++) {
        await page.evaluate((t) => window.seek(t), i / fps);
        const buf = await page.screenshot({ type: "jpeg", quality: 94 });
        if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
      }
      ff.stdin.end();
      await done;
      await page.close();
      console.log(`${file}  ${duration}s  ${total} frames  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
  }
} finally {
  await browser.close();
}
