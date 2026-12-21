// SubTube 워드마크(상단 바 로고 옆 글자)를 만든다: cd assets/brand/wordmark && npm ci && node gen-wordmark.mjs
//
// 아이콘의 SUB 레터링(통통한 둥근 획, 오른쪽 기울기, 글자마다 살짝 흔들림, 거의 맞닿는 자간)을
// "SubTube" 전체로 넓힌 모양이다. 바탕 글리프는 Fredoka Medium 500(SIL OFL 1.1, NOTICE 참고)이고
// 1) 글자마다 조금 돌리고 위아래로 흔든 뒤 2) 쌍마다 외곽선 사이 거리를 재서 자간을 맞추고
// 3) 원으로 살짝 부풀려(32 방향 사본 합치기) 획 끝을 둥글게 하고 4) 오른쪽으로 기울인다.
// 결과는 폰트에 의존하지 않는 path 하나다(fill="currentColor").
//
// 만드는 파일
//   assets/brand/wordmark/subtube-wordmark.svg   원본 SVG (currentColor)
//   src/components/wordmarkPath.ts               앱이 인라인 SVG 로 그리는 viewBox 와 path
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import opentype from "opentype.js";
import paper from "paper/dist/paper-core.js";

const require = createRequire(import.meta.url);
const here = (p) => new URL(p, import.meta.url).pathname;
const repo = (p) => new URL(`../../../${p}`, import.meta.url).pathname;

const TEXT = "SubTube";
const U = 100; // 작업용 글자 크기(px)
const WEIGHT = 500;
const TRACK = 0.03; // 기본 자간(em). 아래 GAP 으로 쌍마다 더 좁힌다.
const GROW = 0.022; // 부풀리는 반지름(em)
const JITTER = 0.6; // 글자별 회전·흔들림 세기
const ROT = [-5, 3.5, -2.5, 3, -3.5, 2.5, -2]; // 도
const DY = [0.01, -0.025, 0.015, -0.02, 0.02, -0.015, 0.01]; // em
// 부풀린 뒤 이웃 글자 외곽선 사이 최소 간격(작업 크기 px). 원래보다 넓히지는 않는다.
// T–u 는 u 가 T 가로획 아래로 들어가게 더 좁히고, b–T 는 b 기둥과 T 가로획 끝이 붙어 보이지 않게 GAP×0.9 에서 멈춘다.
const GAP = 4.6;
const GAP_T_RIGHT = 3.4;
const GAP_T_LEFT = GAP * 0.9;
const SHEAR = -0.12; // 오른쪽 기울기
const SCALE = 0.17; // 작업 크기 → 상단 바 크기(글자 높이 약 14px)
const PAD = 0.5;

const fontFile = require.resolve(`@fontsource/fredoka/files/fredoka-latin-${WEIGHT}-normal.woff`);
const buf = readFileSync(fontFile);
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const em = font.unitsPerEm;

paper.setup(new paper.Size(1, 1));

// 1) 글리프 배치 + 글자별 회전·흔들림
const glyphs = font.stringToGlyphs(TEXT);
let x = 0;
const shapes = glyphs.map((g, i) => {
  const bb = g.getBoundingBox();
  const cx = x + ((bb.x1 + bb.x2) / 2 / em) * U;
  const s = new paper.CompoundPath(g.getPath(x, 0, U).toPathData(3));
  s.rotate(ROT[i] * JITTER, new paper.Point(cx, 0));
  s.translate(new paper.Point(0, DY[i] * JITTER * U));
  x += (g.advanceWidth / em) * U;
  if (i < glyphs.length - 1) x += (font.getKerningValue(g, glyphs[i + 1]) / em) * U + TRACK * U;
  return s;
});

// 2) 쌍마다 자간 맞추기
const dist = (a, b) => {
  if (a.intersects(b)) return -1;
  let m = Infinity;
  for (const pa of a.children || [a]) {
    for (let t = 0; t < pa.length; t += 0.6) {
      const p = pa.getPointAt(t);
      m = Math.min(m, p.getDistance(b.getNearestPoint(p)));
    }
  }
  return m;
};
const grow = GROW * U;
for (let i = 0; i + 1 < shapes.length; i++) {
  let d = dist(shapes[i], shapes[i + 1]) - 2 * grow;
  const want = TEXT[i] === "T" ? GAP_T_RIGHT : TEXT[i + 1] === "T" ? GAP_T_LEFT : GAP;
  const target = Math.min(d, want);
  for (let it = 0; it < 12 && Math.abs(d - target) > 0.08; it++) {
    const step = d < 0 ? 3 : (target - d) * 0.8;
    for (let j = i + 1; j < shapes.length; j++) shapes[j].translate(new paper.Point(step, 0));
    d = dist(shapes[i], shapes[i + 1]) - 2 * grow;
  }
  if (d < 0) throw new Error(`${TEXT[i]}${TEXT[i + 1]} 가 겹친다`);
}

// 3) 합치고 부풀리기
let shape = shapes.reduce((acc, s) => acc.unite(s));
let acc = shape.clone();
const N = 32;
for (let i = 0; i < N; i++) {
  const a = (i / N) * Math.PI * 2;
  const c = shape.clone();
  c.translate(new paper.Point(Math.cos(a) * grow, Math.sin(a) * grow));
  acc = acc.unite(c);
}
shape = acc;
for (const c of shape.children || [shape]) c.simplify(0.06);

// 4) 기울이고 상단 바 크기로
shape.transform(new paper.Matrix(1, 0, SHEAR, 1, 0, 0));
shape.scale(SCALE, new paper.Point(0, 0));

const r = shape.bounds;
const vx = +(r.left - PAD).toFixed(2);
const vy = +(r.top - PAD).toFixed(2);
const vw = +(r.width + PAD * 2).toFixed(2);
const vh = +(r.height + PAD * 2).toFixed(2);
const viewBox = `${vx} ${vy} ${vw} ${vh}`;
const d = shape.pathData.replace(/-?\d*\.\d+/g, (n) => String(+(+n).toFixed(2)));

writeFileSync(
  here("subtube-wordmark.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${vw}" height="${vh}" role="img" aria-label="SubTube"><path fill="currentColor" d="${d}"/></svg>\n`,
);
writeFileSync(
  repo("src/components/wordmarkPath.ts"),
  `// assets/brand/wordmark/gen-wordmark.mjs 가 만든 파일이다. 손으로 고치지 않는다.\n` +
    `export const WORDMARK_VIEWBOX = "${viewBox}";\n` +
    `export const WORDMARK_WIDTH = ${vw};\n` +
    `export const WORDMARK_HEIGHT = ${vh};\n` +
    `export const WORDMARK_PATH =\n  "${d}";\n`,
);
console.log(`subtube-wordmark.svg ${vw}x${vh}, path ${d.length} chars`);
