// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { themeScript } from "./theme.ts";

function run(session: string | undefined, store: Record<string, string>) {
  const dataset: Record<string, string> = session === undefined ? {} : { session };
  const localStorage = { getItem: (k: string) => store[k] ?? null };
  runInNewContext(themeScript, { document: { documentElement: { dataset } }, localStorage });
  return dataset.theme;
}

test("로그인 전에는 저장된 테마를 무시하고 기기 테마를 따른다", () => {
  assert.equal(run("0", { theme: "dark", signedIn: "1" }), undefined);
  assert.equal(run(undefined, { theme: "dark" }), undefined);
});

test("로그인했으면 저장된 테마를 쓴다", () => {
  assert.equal(run("1", { theme: "light" }), "light");
  assert.equal(run(undefined, { theme: "dark", signedIn: "1" }), "dark");
  assert.equal(run("1", {}), undefined);
});
