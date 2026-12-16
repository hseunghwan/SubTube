// node --test src/lib/*.test.ts src/server/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

test("every src/server/api/**/route.ts is in the route table", () => {
  const files = readdirSync(path.join(here, "api"), { recursive: true })
    .map(String)
    .filter((f) => f.endsWith("route.ts"))
    .map((f) => "/api/" + path.dirname(f).split(path.sep).join("/"));
  const table = readFileSync(path.join(here, "routes.ts"), "utf8");
  const listed = [...table.matchAll(/\["(\/api\/[^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(listed.sort(), files.sort());
});
