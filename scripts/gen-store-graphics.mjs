// 스토어 등록정보용 그래픽 초안을 만든다: node scripts/gen-store-graphics.mjs
//   docs/store/assets/feature-graphic-1024x500.png  Google Play 피처 그래픽(24비트 PNG, 알파 없음)
// YouTube 아이콘 판 모양을 쓰지 않는 글자 위주 초안이다(docs/store/README.md '로고' 참고). 로고를 바꾸면 다시 만든다.
import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const file = (p) => new URL(`../${p}`, import.meta.url).pathname;
await mkdir(file("docs/store/assets"), { recursive: true });

const W = 1024;
const H = 500;
const font = "'Apple SD Gothic Neo', 'Helvetica Neue', sans-serif";

// 오른쪽에 피드 카드 모양을 추상적으로 그린다(실제 영상·썸네일은 넣지 않는다).
const cards = [];
for (let r = 0; r < 3; r++) {
  for (let c = 0; c < 2; c++) {
    const x = 610 + c * 190;
    const y = 70 + r * 125;
    cards.push(
      `<rect x="${x}" y="${y}" width="170" height="80" rx="10" fill="${(r + c) % 2 ? "#2a2a2a" : "#333"}"/>`,
      `<rect x="${x}" y="${y + 88}" width="140" height="9" rx="4" fill="#3d3d3d"/>`,
      `<rect x="${x}" y="${y + 102}" width="90" height="7" rx="3" fill="#2f2f2f"/>`,
    );
  }
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#0f0f0f"/>
  ${cards.join("\n  ")}
  <text x="64" y="215" font-family="${font}" font-size="96" font-weight="800" fill="#ffffff" letter-spacing="-3">subtube</text>
  <text x="68" y="285" font-family="${font}" font-size="34" font-weight="600" fill="#f1f1f1">고른 구독 채널만 모아 보는 피드</text>
  <text x="68" y="330" font-family="${font}" font-size="24" fill="#aaaaaa">Only the subscriptions you pick, in one quiet feed</text>
</svg>`;

await sharp(Buffer.from(svg)).flatten({ background: "#0f0f0f" }).removeAlpha().png().toFile(file("docs/store/assets/feature-graphic-1024x500.png"));
console.log("docs/store/assets/feature-graphic-1024x500.png");
