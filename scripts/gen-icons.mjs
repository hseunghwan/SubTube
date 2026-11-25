// public/icons/logo.svg 로 PWA 아이콘 PNG 를 만든다: node scripts/gen-icons.mjs
import sharp from "sharp";
import { readFile } from "node:fs/promises";

const svg = await readFile(new URL("../public/icons/logo.svg", import.meta.url));
const out = (name) => new URL(`../public/icons/${name}`, import.meta.url).pathname;

for (const size of [192, 512]) {
  await sharp(svg, { density: 512 }).resize(size, size).png().toFile(out(`icon-${size}.png`));
}
await sharp(svg, { density: 512 }).resize(180, 180).flatten({ background: "#3d63dd" }).png().toFile(out("apple-touch-icon.png"));

// maskable: 안전 영역(80%) 안에 로고를 두고 배경을 꽉 채운다.
const inner = await sharp(svg, { density: 512 }).resize(360, 360).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: "#5a5fe8" } })
  .composite([{ input: inner, gravity: "center" }])
  .png()
  .toFile(out("maskable-512.png"));
console.log("icons generated");
