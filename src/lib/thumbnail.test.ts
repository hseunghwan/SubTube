import assert from "node:assert/strict";
import { test } from "node:test";
import { TOP_LEVEL, fallbackLevel, isMissingThumb, thumbSrcSet, ytThumbId } from "./thumbnail.ts";

test("ytThumbId reads the video id from i.ytimg.com URLs only", () => {
  assert.equal(ytThumbId("https://i.ytimg.com/vi/aqz-KE-bpKQ/mqdefault.jpg"), "aqz-KE-bpKQ");
  assert.equal(ytThumbId("https://i4.ytimg.com/vi/_ZUqEla8nko/hqdefault.jpg"), "_ZUqEla8nko");
  assert.equal(ytThumbId("https://i.ytimg.com/vi_webp/abc_DEF-123/maxresdefault.webp"), "abc_DEF-123");
  assert.equal(ytThumbId("data:image/svg+xml;utf8,%3Csvg"), null);
  assert.equal(ytThumbId("https://yt3.ggpht.com/abc=s88"), null);
});

test("thumbSrcSet lists sizes up to the allowed level with width descriptors", () => {
  assert.equal(
    thumbSrcSet("ID", TOP_LEVEL),
    "https://i.ytimg.com/vi/ID/mqdefault.jpg 320w, https://i.ytimg.com/vi/ID/hqdefault.jpg 480w, " +
      "https://i.ytimg.com/vi/ID/sddefault.jpg 640w, https://i.ytimg.com/vi/ID/maxresdefault.jpg 1280w",
  );
  assert.equal(thumbSrcSet("ID", 1), "https://i.ytimg.com/vi/ID/mqdefault.jpg 320w, https://i.ytimg.com/vi/ID/hqdefault.jpg 480w");
});

test("fallbackLevel drops below the size that failed", () => {
  assert.equal(fallbackLevel("https://i.ytimg.com/vi/ID/maxresdefault.jpg", 3), 2);
  // sd가 실패하면 maxres도 없다고 보지 않고 sd 아래로 내린다.
  assert.equal(fallbackLevel("https://i.ytimg.com/vi/ID/sddefault.jpg", 3), 1);
  // 이미 낮춘 뒤 늦게 도착한 실패는 더 낮추지 않는다.
  assert.equal(fallbackLevel("https://i.ytimg.com/vi/ID/maxresdefault.jpg", 1), null);
  assert.equal(fallbackLevel("https://i.ytimg.com/vi/ID/mqdefault.jpg", 3), null);
});

test("isMissingThumb spots the 120x90 grey placeholder", () => {
  assert.equal(isMissingThumb(120, 90), true);
  assert.equal(isMissingThumb(1280, 720), false);
  assert.equal(isMissingThumb(480, 360), false);
});
