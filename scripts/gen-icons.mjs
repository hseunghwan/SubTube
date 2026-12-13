// public/icons/logo-mark.svg(YouTube 아이콘 판 29:20 + 오너의 SUB 글자)로 파비콘·PWA·애플 아이콘을 만든다: node scripts/gen-icons.mjs
import sharp from "sharp";
import { copyFile, readFile, writeFile } from "node:fs/promises";

const BRAND = "#FF0033";
const file = (p) => new URL(`../${p}`, import.meta.url).pathname;
const mark = await readFile(file("public/icons/logo-mark.svg"), "utf8");
const [, vx, vy, vw, vh] = mark.match(/viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/).map(Number);
const inner = mark.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
const letters = inner.match(/<path fill="#FFFFFF"[^>]*\/?>/)[0];
// 흰 SUB 글자의 범위 (원본 좌표, 조절점 포함이라 실제보다 약간 넉넉하다)
const nums = letters.match(/ d="([^"]*)"/)[1].match(/-?\d+\.?\d*/g).map(Number);
const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
const L = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };

// 정사각형 캔버스(투명) 가운데에 로고 전체를 폭 ratio 로 놓는다.
function squareSvg(ratio) {
  const s = (100 * ratio) / vw, h = vh * s;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g transform="translate(${(100 - vw * s) / 2} ${(100 - h) / 2}) scale(${s}) translate(${-vx} ${-vy})">${inner}</g></svg>\n`;
}
// 빨간 바탕을 꽉 채우고 흰 글자만 지름 safe 비율의 원 안에 놓는다 (maskable·iOS·안드로이드 adaptive 와 같은 규칙).
function fullBleedSvg(safe) {
  const s = (50 * safe) / Math.hypot(L.w / 2, L.h / 2);
  const tx = 50 - s * (L.x + L.w / 2), ty = 50 - s * (L.y + L.h / 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${BRAND}"/><g transform="translate(${tx} ${ty}) scale(${s})">${letters}</g></svg>\n`;
}
const png = (svg, size, out) => sharp(Buffer.from(svg), { density: Math.ceil((72 * size) / 100) * 4 }).resize(size, size).png().toFile(file(out));

const square = squareSvg(0.92);
await writeFile(file("public/icons/logo.svg"), square);
await writeFile(file("src/app/icon.svg"), square);
await png(square, 192, "public/icons/icon-192.png");
await png(square, 512, "public/icons/icon-512.png");
await png(square, 120, "public/icons/logo-120.png");
// maskable: 안전 영역은 가운데 지름 80% 원. 여유를 두고 76% 안에 글자를 둔다.
await png(fullBleedSvg(0.76), 512, "public/icons/maskable-512.png");
// iOS 는 투명 부분을 검게 칠하므로 apple-touch-icon 은 빨간 바탕을 채운다.
await png(fullBleedSvg(0.8), 180, "public/icons/apple-touch-icon.png");
await copyFile(file("public/icons/apple-touch-icon.png"), file("src/app/apple-icon.png"));
console.log("icons generated", L);
