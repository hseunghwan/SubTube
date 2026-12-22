// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { test } from "node:test";
import { scrubString } from "./sentry.ts";

test("search terms in URLs are filtered before they reach Sentry", () => {
  assert.equal(scrubString("/api/search?q=%ED%95%B5%EC%8B%AC&kind=video"), "/api/search");
  assert.equal(scrubString("DELETE /api/search-history?q=abc"), "DELETE /api/search-history");
  assert.equal(scrubString("/faq=1"), "/faq=1");
  assert.equal(scrubString("q=abc&kind=video"), "q=[filtered]&kind=video");
  assert.equal(scrubString("at https://a.example/watch?v=dQw4w9WgXcQ#t=1, retry"), "at https://a.example/watch retry");
  assert.equal(scrubString("and/or? yes #1"), "and/or? yes #1");
});
