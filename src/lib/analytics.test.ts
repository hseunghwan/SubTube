// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { test } from "node:test";
import { gtagInit, MILESTONES, claimMilestone, pickUtm } from "./analytics.ts";

test("pickUtm keeps only utm_* and drops long or control values", () => {
  const q = new URLSearchParams({
    utm_source: "test",
    utm_medium: "test",
    utm_campaign: "funnel-check",
    utm_term: "x".repeat(101),
    email: "a@b.c",
    gclid: "abc",
  });
  assert.equal(pickUtm(q), "utm_source=test&utm_medium=test&utm_campaign=funnel-check");
  assert.equal(pickUtm(new URLSearchParams("utm_source=a%0Ab")), "");
  assert.equal(pickUtm(new URLSearchParams("")), "");
});

test("claimMilestone fires once for a new account", () => {
  const d: { milestones?: (typeof MILESTONES)[number][] } = { milestones: [] };
  assert.equal(claimMilestone(d, "first_channel_selected"), true);
  assert.equal(claimMilestone(d, "first_channel_selected"), false);
  assert.equal(claimMilestone(d, "first_video_play"), true);
  assert.equal(claimMilestone(d, "first_video_play"), false);
});

test("claimMilestone never fires for accounts made before analytics", () => {
  const d: { milestones?: (typeof MILESTONES)[number][] } = {};
  assert.equal(claimMilestone(d, "first_video_play"), false);
  assert.deepEqual(d.milestones, [...MILESTONES]);
  assert.equal(claimMilestone(d, "first_channel_selected"), false);
});

test("ad personalization is turned off before gtag starts, or the first page_view goes out without it", () => {
  const init = gtagInit();
  const off = init.indexOf('gtag("set","allow_ad_personalization_signals",false)');
  const start = init.indexOf('gtag("js"');
  assert.ok(off >= 0 && off < start, "set 이 js 보다 앞");
  assert.ok(init.indexOf('"user_properties"') < start);
  assert.ok(start < init.indexOf('gtag("config"'));
});
