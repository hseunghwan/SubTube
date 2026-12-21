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

test("로그인 전 기본값은 기기 테마이고, 로그인 때 고른 테마는 쓰지 않는다", () => {
  assert.equal(run("0", {}), undefined);
  assert.equal(run("0", { theme: "dark", signedIn: "1" }), undefined);
  assert.equal(run(undefined, { theme: "dark" }), undefined);
});

test("로그인 전에 ⋮ 에서 고른 테마를 쓴다", () => {
  assert.equal(run("0", { themeGuest: "light", theme: "dark" }), "light");
  assert.equal(run(undefined, { themeGuest: "dark" }), "dark");
});

test("로그인했으면 계정 메뉴에서 고른 테마를 쓴다", () => {
  assert.equal(run("1", { theme: "light", themeGuest: "dark" }), "light");
  assert.equal(run(undefined, { theme: "dark", signedIn: "1" }), "dark");
  assert.equal(run("1", { themeGuest: "dark" }), undefined);
});
