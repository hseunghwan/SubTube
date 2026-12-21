// 언어 사전과 언어 고르기 규칙.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { LOCALES, LOCALE_NAMES, legalLocale, resolveLocale } from "./locale.ts";

const dir = new URL("../messages/", import.meta.url);
const read = (l: string): Record<string, string> => JSON.parse(readFileSync(new URL(`${l}.json`, dir), "utf8"));
const ko = read("ko");
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test("사전 파일은 지원 언어와 정확히 같다", () => {
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")).sort();
  assert.deepEqual(files, [...LOCALES].sort());
  assert.deepEqual(Object.keys(LOCALE_NAMES).sort(), [...LOCALES].sort());
});

for (const l of LOCALES) {
  test(`${l}: 키가 ko 와 같고, 빈 문구가 없고, 자리표시자가 같다`, () => {
    const m = read(l);
    assert.deepEqual(Object.keys(m).sort(), Object.keys(ko).sort());
    for (const [k, v] of Object.entries(m)) {
      assert.ok(typeof v === "string" && v.trim(), `${l}.${k} 가 비어 있다`);
      assert.deepEqual(placeholders(v), placeholders(ko[k]), `${l}.${k} 자리표시자`);
    }
  });
}

test("수에 따라 고르는 키는 .one 과 .other 가 함께 있다", () => {
  for (const k of Object.keys(ko)) {
    if (k.endsWith(".one")) assert.ok(`${k.slice(0, -4)}.other` in ko, k);
    if (k.endsWith(".other")) assert.ok(`${k.slice(0, -6)}.one` in ko, k);
  }
});

test("기기 언어로 고른다", () => {
  assert.equal(resolveLocale(null, ["ko-KR"]), "ko");
  assert.equal(resolveLocale(null, ["en-GB"]), "en");
  assert.equal(resolveLocale(null, ["ja"]), "ja");
  assert.equal(resolveLocale(null, ["de-AT"]), "de");
  assert.equal(resolveLocale(null, ["fr-CA", "en"]), "fr");
  assert.equal(resolveLocale(null, ["vi-VN"]), "vi");
  assert.equal(resolveLocale(null, ["th-TH"]), "th");
  assert.equal(resolveLocale(null, ["id-ID"]), "id");
  assert.equal(resolveLocale(null, ["in-ID"]), "id");
});

test("중국어: 번체·홍콩·마카오는 zh-TW, 나머지는 zh-CN", () => {
  for (const tag of ["zh-TW", "zh-HK", "zh-MO", "zh-Hant", "zh-Hant-HK", "zh_TW"]) assert.equal(resolveLocale(null, [tag]), "zh-TW", tag);
  for (const tag of ["zh-CN", "zh", "zh-Hans", "zh-SG", "zh-Hans-HK"]) assert.equal(resolveLocale(null, [tag]), "zh-CN", tag);
});

test("포르투갈어·스페인어 변형은 pt-BR, es-419 로 묶는다", () => {
  for (const tag of ["pt", "pt-PT", "pt-BR"]) assert.equal(resolveLocale(null, [tag]), "pt-BR", tag);
  for (const tag of ["es", "es-ES", "es-MX", "es-419"]) assert.equal(resolveLocale(null, [tag]), "es-419", tag);
});

test("지원하지 않는 언어는 다음 선호 언어, 없으면 영어", () => {
  assert.equal(resolveLocale(null, ["ru-RU", "ja-JP"]), "ja");
  assert.equal(resolveLocale(null, ["ru-RU"]), "en");
  assert.equal(resolveLocale(null, []), "en");
});

test("저장된 선택이 기기 언어보다 먼저다. 모르는 값은 무시한다", () => {
  assert.equal(resolveLocale("th", ["ko-KR"]), "th");
  assert.equal(resolveLocale("xx", ["ko-KR"]), "ko");
});

test("레이아웃 인라인 스크립트로 넣은 본문도 같은 답을 낸다", () => {
  const inline = new Function(`return (${resolveLocale.toString()})`)() as typeof resolveLocale;
  assert.equal(inline(null, ["zh-HK"]), "zh-TW");
  assert.equal(inline(null, ["ru"]), "en");
});

test("법률 문서는 한국어와 영어만", () => {
  assert.equal(legalLocale("ko"), "ko");
  for (const l of LOCALES.filter((x) => x !== "ko")) assert.equal(legalLocale(l), "en");
});
