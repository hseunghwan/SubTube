// 개발: API 서버(src/server, 바뀌면 다시 빌드·재시작)와 next dev(UI)를 함께 띄운다. next dev 는 /api 를 API 서버로 넘긴다.
//   npm run dev   → http://127.0.0.1:3417 (UI), API 서버는 127.0.0.1:3418
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const API_PORT = process.env.SUBTUBE_API_PORT ?? "3418";
const children = [
  spawn("node", ["scripts/build-server.mjs", "--watch"], { cwd: root, stdio: "inherit" }),
  spawn(
    "node",
    ["--watch-path=dist", "--env-file-if-exists=.env.local", "--env-file-if-exists=.env.development.local", "dist/server.mjs"],
    { cwd: root, stdio: "inherit", env: { ...process.env, PORT: API_PORT, SUBTUBE_OUT_DIR: "out-dev-none" } },
  ),
  spawn("npx", ["next", "dev", "-H", "127.0.0.1", "-p", "3417"], { cwd: root, stdio: "inherit", env: { ...process.env, SUBTUBE_API_PORT: API_PORT } }),
];
const stop = () => children.forEach((c) => c.kill("SIGTERM"));
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
