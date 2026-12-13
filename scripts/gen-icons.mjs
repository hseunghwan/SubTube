// public/icons/logo-mark.svg(YouTube 아이콘 판 29:20 + 오너의 SUB 글자)로 웹·안드로이드 아이콘을 모두 만든다: node scripts/gen-icons.mjs
//   웹: 파비콘, PWA any(투명), maskable·apple-touch-icon(흰 바탕)
//   안드로이드: adaptive icon 전경·monochrome 벡터, 흰 배경, 스플래시 벡터, 밀도별 레거시 png, 스토어용 512
import sharp from "sharp";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const mark = await readFile(file("public/icons/logo-mark.svg"), "utf8");
const [, , , VW, VH] = mark.match(/viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/).map(Number);
const plate = mark.match(/<path fill="#FF0033" d="([^"]*)"/)[1];
const lettersRaw = mark.match(/<path fill="#FFFFFF"[^>]* d="([^"]*)"/)[1];
const [, ltx, lty, ls] = mark.match(/<g transform="translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)"/).map(Number);

// 글자 path(절대 좌표 M/C/Z)를 로고 좌표(29x20)로 옮겨 굽는다. 안드로이드 벡터는 path 하나에 변환을 걸 수 없어서.
const letters = lettersRaw.replace(/-?\d+\.?\d*,-?\d+\.?\d*/g, (pair) => {
  const [x, y] = pair.split(",").map(Number);
  return `${+(ltx + ls * x).toFixed(3)},${+(lty + ls * y).toFixed(3)}`;
});
const logo = `<path fill="#FF0033" d="${plate}"/><path fill="#FFFFFF" fill-rule="evenodd" d="${letters}"/>`;
const halfDiag = Math.hypot(VW / 2, VH / 2);

// 100x100 캔버스 가운데에 로고를 놓는다. fit: { width } 폭 비율 또는 { radius } 로고 네 모서리가 들어갈 원의 반지름 비율.
function canvas({ width, radius }, background) {
  const s = width ? (100 * width) / VW : (50 * radius) / halfDiag;
  const t = `translate(${(100 - VW * s) / 2} ${(100 - VH * s) / 2}) scale(${s})`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${background ? `<rect width="100" height="100" fill="${background}"/>` : ""}<g transform="${t}">${logo}</g></svg>\n`;
}
const png = (svg, size, out) => sharp(Buffer.from(svg), { density: Math.ceil((72 * size) / 100) * 4 }).resize(size, size).png().toFile(file(out));
const masked = async (svg, size, out, shape) => {
  const m = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${shape(size)}</svg>`);
  const img = await sharp(Buffer.from(svg), { density: Math.ceil((72 * size) / 100) * 4 }).resize(size, size).png().toBuffer();
  await sharp(img).composite([{ input: m, blend: "dest-in" }]).png().toFile(file(out));
};

// ---------- 웹 ----------
const square = canvas({ width: 0.92 });
await writeFile(file("public/icons/logo.svg"), square);
await writeFile(file("src/app/icon.svg"), square);
await png(square, 192, "public/icons/icon-192.png");
await png(square, 512, "public/icons/icon-512.png");
await png(square, 120, "public/icons/logo-120.png");
// maskable: 안전 영역은 가운데 지름 80% 원. 로고 네 모서리가 지름 76% 원 안에 들어가게.
await png(canvas({ radius: 0.76 }, "#FFFFFF"), 512, "public/icons/maskable-512.png");
// iOS 는 투명 부분을 검게 칠하고 둥근 사각형으로 자르므로 흰 바탕을 채운다.
await png(canvas({ width: 0.72 }, "#FFFFFF"), 180, "public/icons/apple-touch-icon.png");
await copyFile(file("public/icons/apple-touch-icon.png"), file("src/app/apple-icon.png"));
// Google OAuth 동의 화면 로고: 정사각형 120x120, 흰 바탕 가운데에 런처 아이콘처럼 판 + SUB.
await mkdir(file("docs/store"), { recursive: true });
await png(canvas({ width: 0.72 }, "#FFFFFF"), 120, "docs/store/oauth-logo-120.png");

// ---------- 안드로이드 ----------
const RES = "android/app/src/main/res";
// adaptive icon: 108dp 캔버스, 안전 영역 지름 66dp 원. 로고 네 모서리를 반지름 31dp 안에.
const k = 31 / halfDiag;
const group = `android:translateX="${+(54 - (VW * k) / 2).toFixed(4)}" android:translateY="${+(54 - (VH * k) / 2).toFixed(4)}" android:scaleX="${+k.toFixed(5)}" android:scaleY="${+k.toFixed(5)}"`;
const vector = (comment, paths) => `<?xml version="1.0" encoding="utf-8"?>
<!-- ${comment} scripts/gen-icons.mjs 가 public/icons/logo-mark.svg 로 만든다. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp"
    android:viewportWidth="108" android:viewportHeight="108">
    <group ${group}>
${paths}
    </group>
</vector>
`;
await writeFile(file(`${RES}/drawable/ic_launcher_foreground.xml`), vector("빨간 YouTube 판 + 흰 SUB (지름 66dp 안전 원 안).", `        <path android:fillColor="#FF0033" android:pathData="${plate}"/>
        <path android:fillColor="#FFFFFF" android:fillType="evenOdd" android:pathData="${letters}"/>`));
// monochrome: 판 실루엣에서 SUB 를 뚫는다 (판과 글자를 한 path 의 evenOdd 로).
await writeFile(file(`${RES}/drawable/ic_launcher_monochrome.xml`), vector("테마 아이콘: 판 실루엣에 SUB 를 뚫은 모양.", `        <path android:fillColor="#FFFFFF" android:fillType="evenOdd" android:pathData="${plate} ${letters}"/>`));
await writeFile(file(`${RES}/values/ic_launcher_background.xml`), `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#FFFFFF</color>
</resources>
`);
// 스플래시(Android 12+): 240dp 캔버스, 흰 원(windowSplashScreenIconBackgroundColor, 지름 160dp) 안에 로고.
// 런처 아이콘과 같은 비율로 로고 네 모서리를 반지름 69dp 안에 둔다.
const ks = 69 / halfDiag;
await writeFile(file(`${RES}/drawable/ic_splash.xml`), `<?xml version="1.0" encoding="utf-8"?>
<!-- 스플래시 아이콘: 빨간 YouTube 판 + 흰 SUB (흰 원 지름 160dp 안). scripts/gen-icons.mjs 가 public/icons/logo-mark.svg 로 만든다. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="240dp" android:height="240dp"
    android:viewportWidth="240" android:viewportHeight="240">
    <group android:translateX="${+(120 - (VW * ks) / 2).toFixed(4)}" android:translateY="${+(120 - (VH * ks) / 2).toFixed(4)}" android:scaleX="${+ks.toFixed(5)}" android:scaleY="${+ks.toFixed(5)}">
        <path android:fillColor="#FF0033" android:pathData="${plate}"/>
        <path android:fillColor="#FFFFFF" android:fillType="evenOdd" android:pathData="${letters}"/>
    </group>
</vector>
`);
// 레거시(API 25 이하 런처, 실제로는 minSdk 26 이라 거의 안 쓰인다): 48dp, 사방 2dp 여백
const legacy = canvas({ width: 0.7 }, "#FFFFFF");
for (const [q, f] of [["mdpi", 1], ["hdpi", 1.5], ["xhdpi", 2], ["xxhdpi", 3], ["xxxhdpi", 4]]) {
  await mkdir(file(`${RES}/mipmap-${q}`), { recursive: true });
  const size = 48 * f, m = 2 * f, w = size - 2 * m;
  await masked(legacy, size, `${RES}/mipmap-${q}/ic_launcher.png`, (s) => `<rect x="${m}" y="${m}" width="${w}" height="${w}" rx="${w * 0.2}"/>`);
  await masked(legacy, size, `${RES}/mipmap-${q}/ic_launcher_round.png`, (s) => `<circle cx="${s / 2}" cy="${s / 2}" r="${s / 2 - m}"/>`);
}
await mkdir(file("android/store"), { recursive: true });
await png(canvas({ width: 0.68 }, "#FFFFFF"), 512, "android/store/play-store-512.png");
console.log("icons generated");
