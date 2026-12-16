// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { MAX_AGE_MS, readEntries, writeEntries } from "./diskCache.ts";

const now = Date.parse("2026-12-16T00:00:00Z");

test("entries round-trip through the cache file", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "subtube-cache-"));
  writeEntries(dir, "t", [["a", { at: now - 1000, v: { n: 1 } }]], 10, now);
  assert.deepEqual([...readEntries<{ n: number }>(dir, "t", now)], [["a", { at: now - 1000, v: { n: 1 } }]]);
});

test("entries older than 30 days are dropped on write and on read (YouTube API data retention)", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "subtube-cache-"));
  writeEntries(dir, "t", [["old", { at: now - MAX_AGE_MS - 1, v: 1 }], ["new", { at: now, v: 2 }]], 10, now);
  assert.deepEqual(Object.keys(JSON.parse(await readFile(path.join(dir, "t.json"), "utf8"))), ["new"]);
  assert.deepEqual([...readEntries(dir, "t", now + MAX_AGE_MS).keys()], []);
});

test("over the limit, the most recently fetched entries are kept", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "subtube-cache-"));
  writeEntries(dir, "t", [["a", { at: now - 3, v: 1 }], ["b", { at: now - 1, v: 2 }], ["c", { at: now - 2, v: 3 }]], 2, now);
  assert.deepEqual([...readEntries(dir, "t", now).keys()].sort(), ["b", "c"]);
});

test("a missing or corrupt cache file reads as empty", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "subtube-cache-"));
  assert.equal(readEntries(dir, "missing", now).size, 0);
  await writeFile(path.join(dir, "bad.json"), "{not json");
  assert.equal(readEntries(dir, "bad", now).size, 0);
});
