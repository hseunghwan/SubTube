// node --test src/lib/*.test.ts src/server/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { resolveStatic, sessionVariants } from "./static.ts";

async function out() {
  const dir = await mkdtemp(path.join(tmpdir(), "subtube-out-"));
  await mkdir(path.join(dir, "_next/static/chunks"), { recursive: true });
  for (const f of ["index.html", "watch.html", "watch.txt", "404.html", "sw.js", "_next/static/chunks/a.js"]) await writeFile(path.join(dir, f), f);
  return dir;
}

test("pretty URLs map to the exported .html files", async () => {
  const dir = await out();
  assert.equal(resolveStatic(dir, "/watch")?.file, path.join(dir, "watch.html"));
  assert.equal(resolveStatic(dir, "/watch.txt")?.type, "text/x-component");
  assert.equal(resolveStatic(dir, "/")?.file, path.join(dir, "index.html"));
  assert.equal(resolveStatic(dir, "/watch/")?.file, path.join(dir, "watch.html"));
});

test("hashed assets are immutable, the service worker and HTML are never cached", async () => {
  const dir = await out();
  assert.match(resolveStatic(dir, "/_next/static/chunks/a.js")!.cacheControl, /immutable/);
  assert.match(resolveStatic(dir, "/sw.js")!.cacheControl, /no-store/);
  assert.match(resolveStatic(dir, "/watch")!.cacheControl, /no-store/);
});

test("unknown paths get 404.html and paths cannot leave the output folder", async () => {
  const dir = await out();
  assert.deepEqual([resolveStatic(dir, "/nope")?.status, resolveStatic(dir, "/nope")?.file], [404, path.join(dir, "404.html")]);
  for (const p of ["/../../etc/passwd", "/%2e%2e/%2e%2e/etc/passwd", "/..%2f..%2fetc%2fpasswd"]) {
    const f = resolveStatic(dir, p);
    assert.ok(!f || f.file.startsWith(dir + path.sep), p);
  }
});

test("the home page gets a session mark on <html> without touching the rest", () => {
  const v = sessionVariants('<!DOCTYPE html><html lang="ko" class="x"><body>hi</body></html>');
  assert.equal(v.in, '<!DOCTYPE html><html data-session="1" lang="ko" class="x"><body>hi</body></html>');
  assert.equal(v.out, '<!DOCTYPE html><html data-session="0" lang="ko" class="x"><body>hi</body></html>');
});
