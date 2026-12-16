// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { mkdtemp, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { AUTOMATION, BotClassifier, cidrsFromChunks, claimOf, DATACENTERS, IpRanges, normIp, RangeCache, verifyRdns, type Dns } from "./bots.ts";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

test("user agents map to bot names and companies", () => {
  const cases: [string, string | null, string | null][] = [
    ["Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "Googlebot", "Google"],
    ["Mozilla/5.0 (compatible; GoogleOther)", "GoogleOther", "Google"],
    ["Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)", "Bingbot", "Microsoft"],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)", "GPTBot", "OpenAI"],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0", "OAI-SearchBot", "OpenAI"],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0", "ChatGPT-User", "OpenAI"],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)", "ClaudeBot", "Anthropic"],
    ["Mozilla/5.0 (compatible; Claude-User/1.0)", "Claude-User", "Anthropic"],
    ["Mozilla/5.0 (compatible; PerplexityBot/1.0)", "PerplexityBot", "Perplexity"],
    ["Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15 (Applebot/0.1)", "Applebot", "Apple"],
    ["Mozilla/5.0 (compatible; Amazonbot/0.1)", "Amazonbot", "Amazon"],
    ["Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)", "Bytespider", "ByteDance"],
    ["meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)", "meta-externalagent", "Meta"],
    ["facebookexternalhit/1.1", "facebookexternalhit", "Meta"],
    ["Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)", "YandexBot", "Yandex"],
    ["DuckDuckBot/1.1; (+http://duckduckgo.com/duckduckbot.html)", "DuckDuckBot", "DuckDuckGo"],
    ["CCBot/2.0 (https://commoncrawl.org/faq/)", "CCBot", "Common Crawl"],
    ["Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)", "AhrefsBot", "Ahrefs"],
    ["Mozilla/5.0 (compatible; SemrushBot/7~bl; +http://www.semrush.com/bot.html)", "SemrushBot", "Semrush"],
    ["Mozilla/5.0+(compatible; UptimeRobot/2.0; http://www.uptimerobot.com/)", "UptimeRobot", "UptimeRobot"],
    ["Mozilla/5.0 (compatible; Yeti/1.1; +https://naver.me/spd)", "Yeti", "Naver"],
    ["Mozilla/5.0 (compatible; SomeNewCrawler/1.0)", "SomeNewCrawler", null],
    ["cycle1223-uptime/1", "cycle1223-uptime", "cycle1223"],
  ];
  for (const [ua, name, org] of cases) {
    const c = claimOf(ua);
    assert.equal(c?.name, name, ua);
    assert.equal(c?.org, org, ua);
  }
  assert.equal(claimOf(CHROME), null);
  assert.equal(claimOf(`${CHROME} SubtubeAndroid/1.4.0`), null);
  assert.equal(claimOf("curl/8.7.1"), null);
  assert.equal(claimOf(undefined), null);
});

test("ip ranges match v4, v6 and mapped addresses", () => {
  const r = IpRanges.fromCidrs(["10.0.0.0/8", "10.1.0.0/16", "192.0.2.4/32", "2001:db8::/32", "2600:1f00::/24", "bogus", "1.2.3.4/40"]);
  assert.equal(r.v4.length / 2, 2); // 10/8 이 10.1/16 을 품는다
  assert.ok(r.has("10.200.3.4"));
  assert.ok(r.has("192.0.2.4"));
  assert.ok(!r.has("192.0.2.5"));
  assert.ok(!r.has("11.0.0.0"));
  assert.ok(r.has("2001:db8:1234::1"));
  assert.ok(r.has("2600:1fff:ffff::"));
  assert.ok(!r.has("2001:db9::1"));
  assert.ok(!r.has("1.2.3.4"));
  assert.equal(normIp("::ffff:10.0.0.1"), "10.0.0.1");
  assert.equal(normIp("not-an-ip"), null);
});

test("lists are read line by line from chunks split anywhere", async () => {
  const aws = JSON.stringify({ prefixes: [{ ipv4Prefix: "1.0.0.0/24" }, { ip_prefix: "2.0.0.0/24", region: "x" }], ipv6_prefixes: [{ ipv6_prefix: "2001:db8::/32" }] }, null, 2);
  const split = (t: string, n: number) => Array.from({ length: Math.ceil(t.length / n) }, (_, i) => t.slice(i * n, i * n + n));
  for (const n of [1, 7, 1000]) assert.deepEqual(await cidrsFromChunks(split(aws, n)), ["1.0.0.0/24", "2.0.0.0/24", "2001:db8::/32"]);
  assert.deepEqual(await cidrsFromChunks([JSON.stringify({ regions: [{ cidrs: [{ cidr: "129.0.0.0/16", tags: ["OCI"] }] }] })]), ["129.0.0.0/16"]);
  assert.deepEqual(await cidrsFromChunks(["5.101.96.0/21,NL,NL-NH,Amsterdam,1098 XH\n2604:a8", "80::/32,US,,,"], true), ["5.101.96.0/21", "2604:a880::/32"]);
  const r = IpRanges.fromCidrs(["10.0.0.0/8", "2001:db8::/32"]);
  const back = IpRanges.fromSaved(JSON.parse(JSON.stringify(r.toSaved())));
  assert.ok(back.has("10.9.9.9") && back.has("2001:db8::5") && !back.has("11.0.0.1"));
});

const fakeDns = (ptr: Record<string, string[] | string>, fwd: Record<string, string[]>): Dns => ({
  async reverse(ip) {
    const v = ptr[ip];
    if (typeof v === "string") throw Object.assign(new Error(v), { code: v });
    if (!v) throw Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" });
    return v;
  },
  async resolve4(h) {
    return fwd[h] ?? [];
  },
  async resolve6(h) {
    return fwd[h] ?? [];
  },
});

test("reverse then forward DNS must agree", async () => {
  const dns = fakeDns(
    { "66.249.66.1": ["crawl-66-249-66-1.googlebot.com"], "1.1.1.1": ["one.one.one.one"], "8.8.8.8": ["evil.googlebot.com.example.net"], "9.9.9.9": "ETIMEOUT", "66.249.66.2": ["crawl-66-249-66-2.googlebot.com."] },
    { "crawl-66-249-66-1.googlebot.com": ["66.249.66.1"], "crawl-66-249-66-2.googlebot.com": ["66.249.66.99"] },
  );
  const g = ["googlebot.com", "google.com"];
  assert.equal(await verifyRdns("66.249.66.1", g, dns), true);
  assert.equal(await verifyRdns("66.249.66.2", g, dns), false); // 정방향이 다른 주소
  assert.equal(await verifyRdns("1.1.1.1", g, dns), false); // 다른 도메인
  assert.equal(await verifyRdns("8.8.8.8", g, dns), false); // 접미사 흉내
  assert.equal(await verifyRdns("7.7.7.7", g, dns), false); // PTR 없음
  assert.equal(await verifyRdns("9.9.9.9", g, dns), null); // DNS 가 답하지 않음
});

function fakeFetch(bodies: Record<string, string>) {
  const calls: string[] = [];
  const fetcher = async (url: string) => {
    calls.push(url);
    const body = bodies[url];
    if (body === undefined) throw new Error("HTTP 503");
    return [body];
  };
  return { calls, fetcher };
}

test("classifier: verified, impostor, unverifiable, automation and humans", async () => {
  const { calls, fetcher } = fakeFetch({
    "https://openai.com/gptbot.json": JSON.stringify({ prefixes: [{ ipv4Prefix: "20.171.0.0/16" }] }),
    "https://ip-ranges.amazonaws.com/ip-ranges.json": JSON.stringify({ prefixes: [{ ip_prefix: "3.0.0.0/8" }], ipv6_prefixes: [] }),
    "https://www.digitalocean.com/geo/google.csv": "104.131.0.0/18,US,US-NY,New York,10001\n",
  });
  const dns = fakeDns({ "66.249.66.1": ["crawl-66-249-66-1.googlebot.com"] }, { "crawl-66-249-66-1.googlebot.com": ["66.249.66.1"] });
  const c = new BotClassifier(new RangeCache(null, fetcher), dns);
  const gptUa = "Mozilla/5.0 (compatible; GPTBot/1.2)";
  const googleUa = "Mozilla/5.0 (compatible; Googlebot/2.1)";
  assert.deepEqual(await c.classify(googleUa, "66.249.66.1"), { name: "Googlebot", org: "Google", verified: true });
  assert.deepEqual(await c.classify(googleUa, "5.6.7.8"), { name: "Googlebot", org: "Google", verified: false });
  assert.deepEqual(await c.classify(gptUa, "20.171.1.1"), { name: "GPTBot", org: "OpenAI", verified: true });
  assert.deepEqual(await c.classify(gptUa, "3.3.3.3"), { name: "GPTBot", org: "OpenAI", verified: false });
  assert.deepEqual(await c.classify("Mozilla/5.0 (compatible; ClaudeBot/1.0)", "3.3.3.3"), { name: "ClaudeBot", org: "Anthropic", verified: null });
  assert.deepEqual(await c.classify(CHROME, "3.3.3.3"), { name: AUTOMATION, org: "AWS", verified: null });
  assert.deepEqual(await c.classify(CHROME, "104.131.5.5"), { name: AUTOMATION, org: "DigitalOcean", verified: null });
  assert.deepEqual(await c.classify("python-requests/2.32", "211.1.1.1"), { name: AUTOMATION, org: null, verified: null });
  for (const scanner of ["Mozilla/5.0 zgrab/0.x", "masscan/1.3 (https://github.com/robertdavidgraham/masscan)", "Nuclei - Open-source project (github.com/projectdiscovery/nuclei)"])
    assert.deepEqual(await c.classify(scanner, "211.1.1.1"), { name: AUTOMATION, org: null, verified: null }, scanner);
  assert.deepEqual(await c.classify("cycle1223-uptime/1", "211.1.1.1"), { name: "cycle1223-uptime", org: "cycle1223", verified: null });
  assert.equal(await c.classify(CHROME, "211.1.1.1"), null);
  assert.equal(await c.classify(`${CHROME} SubtubeAndroid/1.4.0`, "::ffff:211.1.1.1"), null);
  assert.deepEqual(await c.classify(googleUa, undefined), { name: "Googlebot", org: "Google", verified: null });
  // 같은 IP 는 캐시에서: 대역 목록도 URL 마다 한 번만 받는다(실패한 Google Cloud·Oracle 은 1시간 동안 다시 받지 않는다)
  const before = calls.length;
  await c.classify(CHROME, "211.1.1.1");
  await c.classify(CHROME, "211.1.1.2");
  assert.equal(calls.length, before);
  assert.equal(new Set(calls).size, calls.length);
  assert.ok(calls.length <= 1 + DATACENTERS.length);
});

test("verification in flight is capped; the rest are unverifiable instead of queued", async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const slow: Dns = { reverse: async () => (await gate, []), resolve4: async () => [], resolve6: async () => [] };
  const c = new BotClassifier(new RangeCache(null, fakeFetch({}).fetcher), slow);
  const ua = "Mozilla/5.0 (compatible; Googlebot/2.1)";
  const all = Array.from({ length: 70 }, (_, i) => c.classify(ua, `203.0.113.${i}`));
  release();
  const res = await Promise.all(all);
  assert.equal(res.filter((b) => b?.verified === false).length, 64);
  assert.equal(res.filter((b) => b?.verified === null).length, 6);
});

test("range lists are saved to disk and reused after a restart, then refreshed daily", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "subtube-bots-"));
  let now = Date.parse("2026-12-16T00:00:00Z");
  const url = "https://openai.com/gptbot.json";
  const first = fakeFetch({ [url]: JSON.stringify({ prefixes: [{ ipv4Prefix: "20.171.0.0/16" }] }) });
  assert.ok((await new RangeCache(dir, first.fetcher, () => now).get(url))?.has("20.171.2.2"));
  assert.equal((await readdir(dir)).length, 1);
  // 재시작: 디스크에서 읽고 받지 않는다
  const second = fakeFetch({});
  const cache = new RangeCache(dir, second.fetcher, () => now);
  assert.ok((await cache.get(url))?.has("20.171.2.2"));
  assert.equal(second.calls.length, 0);
  // 하루 뒤: 가진 것을 바로 쓰고 뒤에서 새로 받는다. 실패해도 가진 목록은 남는다
  now += 25 * 60 * 60 * 1000;
  assert.ok((await cache.get(url))?.has("20.171.2.2"));
  assert.equal(second.calls.length, 1);
});
