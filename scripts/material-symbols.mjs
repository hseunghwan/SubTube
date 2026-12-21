// 앱에서 쓰는 Material Symbols 아이콘만 받아 저장소에 두고, Icon 컴포넌트가 읽는 path 표를 만든다.
//
//   node scripts/material-symbols.mjs          SVG 폴더 → src/components/icons/paths.ts
//   node scripts/material-symbols.mjs --fetch  아래 목록의 SVG 를 Google 저장소에서 다시 받은 뒤 같은 일을 한다
//
// 세트: Material Symbols Rounded, weight 300, grade 0, optical size 24 (Apache-2.0,
// https://github.com/google/material-design-icons). 아이콘을 더하려면 NAMES / FILLED 에 넣고 --fetch 로 돌린다.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DIR = "src/components/icons/material";
const OUT = "src/components/icons/paths.ts";
const STYLE = "materialsymbolsrounded";
const AXES = "wght300";

/** FILL 0 으로 쓰는 아이콘 */
const NAMES = [
  "add", "arrow_back", "bookmark", "check", "checklist", "chevron_right", "close", "closed_caption", "contrast",
  "dark_mode", "expand_more", "history", "home", "light_mode", "link", "lock", "logout", "menu",
  "more_vert", "north_west", "open_in_new", "pip_exit", "play_arrow", "keep", "language", "refresh", "reply", "schedule", "search",
  "smart_display", "thumb_down", "thumb_up", "volume_off", "volume_up",
];
/** FILL 1 로도 쓰는 아이콘(선택·켜짐 상태, 재생 버튼) */
const FILLED = ["bookmark", "closed_caption", "home", "pause", "play_arrow", "thumb_down", "thumb_up"];

if (process.argv.includes("--fetch")) {
  const base = "https://raw.githubusercontent.com/google/material-design-icons/master/symbols/web";
  const jobs = [
    ...NAMES.map((n) => [n, `${n}_${AXES}_24px.svg`, `${n}.svg`]),
    ...FILLED.map((n) => [n, `${n}_${AXES}fill1_24px.svg`, `${n}-fill.svg`]),
  ];
  for (const [name, remote, local] of jobs) {
    const res = await fetch(`${base}/${name}/${STYLE}/${remote}`);
    if (!res.ok) throw new Error(`${remote}: ${res.status}`);
    writeFileSync(join(DIR, local), await res.text());
  }
}

const entries = readdirSync(DIR)
  .filter((f) => f.endsWith(".svg"))
  .sort()
  .map((f) => {
    const svg = readFileSync(join(DIR, f), "utf8");
    if (!svg.includes('viewBox="0 -960 960 960"')) throw new Error(`${f}: viewBox 가 다르다`);
    const paths = [...svg.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
    if (paths.length !== 1) throw new Error(`${f}: path 가 ${paths.length}개`);
    return [f.replace(/\.svg$/, ""), paths[0]];
  });

writeFileSync(
  OUT,
  `// node scripts/material-symbols.mjs 로 만든 파일. 직접 고치지 않는다.\n` +
    `// Material Symbols Rounded, wght 300, GRAD 0, opsz 24 — Apache-2.0, Google.\n` +
    `export const paths = {\n${entries.map(([k, d]) => `  ${JSON.stringify(k)}: ${JSON.stringify(d)},`).join("\n")}\n} as const;\n`,
);
console.log(`${entries.length} icons → ${OUT}`);
