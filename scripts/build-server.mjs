// src/server/main.ts 와 그것이 쓰는 코드를 파일 하나(dist/server.mjs)로 묶는다. VM 에는 node_modules 없이 이 파일과 out/ 만 올린다.
//   node scripts/build-server.mjs          한 번 빌드
//   node scripts/build-server.mjs --watch  바뀔 때마다 다시 빌드(scripts/dev.mjs 가 쓴다)
import * as esbuild from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const options = {
  entryPoints: [path.join(root, "src/server/main.ts")],
  outfile: path.join(root, "dist/server.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  alias: { "@": path.join(root, "src") },
  // CommonJS 의존성(require)이 ESM 묶음 안에서 돌도록.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  legalComments: "none",
  logLevel: "warning",
  metafile: true,
};

if (process.argv.includes("--watch")) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log("[build-server] watching");
} else {
  const r = await esbuild.build(options);
  const bytes = Object.values(r.metafile.outputs).reduce((s, o) => s + o.bytes, 0);
  console.log(`[build-server] dist/server.mjs ${(bytes / 1024).toFixed(0)} KB`);
}
