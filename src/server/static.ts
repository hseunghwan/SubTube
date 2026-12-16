// out/(next build 의 정적 내보내기)에서 요청 경로에 맞는 파일을 찾는다. node 내장 모듈만 쓴다.
import { readFileSync, statSync } from "node:fs";
import path from "node:path";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".txt": "text/x-component",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".map": "application/json",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".xml": "application/xml",
};

export type StaticFile = { file: string; type: string; cacheControl: string; status: number };

/** 해시가 붙은 빌드 산출물은 바뀌지 않으므로 1년, sw.js 와 HTML 은 매번 확인, 나머지는 1시간. */
function cacheControl(urlPath: string, ext: string): string {
  if (urlPath.startsWith("/_next/static/")) return "public, max-age=31536000, immutable";
  if (urlPath === "/sw.js" || ext === ".html" || ext === ".txt") return "no-cache, no-store, must-revalidate";
  return "public, max-age=3600";
}

function isFile(p: string): boolean {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}

/**
 * /watch → watch.html, / → index.html, /watch.txt 처럼 정확한 파일은 그대로. out/ 밖으로 나가는 경로는 거절한다.
 * 맞는 파일이 없으면 404.html 을 404 로.
 */
export function resolveStatic(outDir: string, urlPath: string): StaticFile | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  const root = path.resolve(outDir);
  const rel = path.normalize(decoded).replace(/^(\.\.(\/|\\|$))+/, "");
  const base = path.join(root, rel);
  if (base !== root && !base.startsWith(root + path.sep)) return null;
  const trimmed = decoded.length > 1 && decoded.endsWith("/") ? base.replace(/[\\/]+$/, "") : base;
  const candidates = [trimmed, `${trimmed}.html`, path.join(trimmed, "index.html")];
  for (const file of candidates) {
    if (!isFile(file)) continue;
    const ext = path.extname(file);
    return { file, type: TYPES[ext] ?? "application/octet-stream", cacheControl: cacheControl(decoded, ext), status: 200 };
  }
  const notFound = path.join(root, "404.html");
  return isFile(notFound) ? { file: notFound, type: TYPES[".html"], cacheControl: cacheControl("", ".html"), status: 404 } : null;
}

/** <html ...> 에 data-session 을 붙인다. index.html 은 한 번 읽어 두 가지로 만들어 둔다. */
export function sessionVariants(indexHtml: string): { in: string; out: string } {
  const mark = (v: "1" | "0") => indexHtml.replace(/<html(\s|>)/, `<html data-session="${v}"$1`);
  return { in: mark("1"), out: mark("0") };
}

export function readIndex(outDir: string): string | null {
  try {
    return readFileSync(path.join(outDir, "index.html"), "utf8");
  } catch {
    return null;
  }
}
