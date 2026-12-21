// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { test } from "node:test";
import { compact, containsAll, queryTerms } from "./searchText.ts";

test("compact folds NFD Hangul to NFC, lowercases and drops every kind of space", () => {
  const nfd = "핵심 개념".normalize("NFD");
  assert.notEqual(nfd, "핵심 개념");
  assert.equal(compact(nfd), "핵심개념");
  assert.equal(compact("AI\u00a0Research\t요약\n"), "airesearch요약");
  assert.equal(compact("zero\u200bwidth"), "zerowidth");
});

test("queryTerms splits on spaces, lowercases, dedupes and keeps only the longer of nested words", () => {
  assert.deepEqual(queryTerms("  리서치   AI "), ["리서치", "ai"]);
  assert.deepEqual(queryTerms("AI ai"), ["ai"]);
  assert.deepEqual(queryTerms("ai ai리서치"), ["ai리서치"]);
  assert.deepEqual(queryTerms("   "), []);
  assert.equal(queryTerms("a b c d e f g h i j k").length, 8);
});

test("a query without spaces matches text written with spaces, in any word order", () => {
  const title = compact("한 번에 이해하는 핵심 개념 (AI 리서치 요약)");
  assert.ok(containsAll(title, queryTerms("핵심개념")));
  assert.ok(containsAll(title, queryTerms("리서치 AI")));
  assert.ok(containsAll(title, queryTerms("요약 핵심")));
  assert.ok(!containsAll(title, queryTerms("리서치 경제")));
});
