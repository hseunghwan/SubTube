// SDK 가 실제로 보내는 봉투(envelope)를 가로채 확인한다. 설정 이름이 바뀌거나 SDK 가 새 정보를 붙이면 여기서 드러난다.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import * as Browser from "@sentry/browser";
import * as Node from "@sentry/node";
import { browserIntegrations, sentryOptions } from "./sentry.ts";

const VIDEO = "dQw4w9WgXcQ", CHANNEL = "UCabcdefghijklmnopqrstuv", TITLE = "비밀 영상 제목", QUERY = "몰래 찾은 말";
const PAGE = `https://subtube.example/watch?v=${VIDEO}&c=${CHANNEL}#t=1`;
const UA = "Mozilla/5.0 Chrome/140.0";
const g = globalThis as Record<string, unknown>;
const saved = new Map<string, PropertyDescriptor | undefined>();
let sent: string[] = [];

const transport = (o: Parameters<typeof Browser.createTransport>[0]) =>
  Browser.createTransport(o, async (req) => {
    sent.push(typeof req.body === "string" ? req.body : new TextDecoder().decode(req.body));
    return {};
  });

beforeEach(() => {
  sent = [];
  const fake = {
    location: { href: PAGE, hostname: "subtube.example", protocol: "https:" },
    addEventListener() {},
    removeEventListener() {},
    document: { location: { href: PAGE }, referrer: `https://subtube.example/?q=${encodeURIComponent(QUERY)}`, addEventListener() {}, visibilityState: "visible" },
    navigator: { userAgent: UA },
  };
  for (const [k, value] of Object.entries(fake)) {
    saved.set(k, Object.getOwnPropertyDescriptor(globalThis, k));
    Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  }
});
afterEach(async () => {
  await Browser.close(1000);
  for (const [k, d] of saved) if (d) Object.defineProperty(globalThis, k, d);
  else delete g[k];
});

const options = { ...sentryOptions, dsn: "https://abc@o1.ingest.us.sentry.io/1", enabled: true, sendClientReports: false };

/** 오류 직전에 목록을 훑고 검색하고 영상을 연 뒤, 그 처리기에서 오류가 난 상황. */
async function crash(S: Pick<typeof Browser, "addBreadcrumb" | "setUser" | "withScope" | "captureException" | "flush">) {
  S.addBreadcrumb({ category: "ui.click", message: `button[aria-label="${TITLE}"]` });
  S.addBreadcrumb({ category: "navigation", data: { from: `/?q=${QUERY}`, to: `/watch?v=${VIDEO}` } });
  S.addBreadcrumb({ category: "fetch", data: { url: `/api/pinned?video=${VIDEO}&channel=${CHANNEL}` } });
  S.setUser({ id: "sub-1", email: "me@example.com" });
  S.withScope((scope) => {
    scope.setExtra("arguments", [{ target: `a[aria-label="${TITLE}"]` }]);
    scope.setContext("state", { q: QUERY });
    S.captureException(new Error(`GET ${PAGE} 실패: me@example.com, /api/search?q=${QUERY.replaceAll(" ", "+")}`));
  });
  await S.flush(1000);
}

function check(raw: string) {
  for (const s of [VIDEO, CHANNEL, TITLE, QUERY, QUERY.replaceAll(" ", "+"), encodeURIComponent(QUERY), "me@example.com", "sub-1"]) {
    assert.ok(!raw.includes(s), `${s} 가 실렸다\n${raw}`);
  }
  const [head, , body] = raw.split("\n").map((l) => JSON.parse(l));
  assert.match(body.exception.values[0].value, /^GET https:\/\/subtube\.example\/watch 실패: \[email\], \/api\/search$/);
  assert.ok(body.exception.values[0].stacktrace.frames.length, "고치는 데 필요한 스택은 남는다");
  for (const k of ["user", "breadcrumbs", "extra"]) assert.equal(body[k], undefined, k);
  return { head, body };
}

test("a browser error report carries no trail of what the user was doing", async () => {
  Browser.init({ ...options, transport, integrations: browserIntegrations });
  await crash(Browser);
  assert.equal(sent.length, 1, "오류 하나만 보낸다(접속 집계 없음)");
  const { body } = check(sent[0]);
  assert.deepEqual(body.request, { url: "https://subtube.example/watch", headers: { "User-Agent": UA } });
  assert.equal(body.sdk.settings.infer_ip, "never");
  assert.deepEqual(Object.keys(body.contexts).sort(), ["culture", "trace"]);
});

test("the default SDK setup would have leaked it (guards the test itself)", async () => {
  Browser.init({ dsn: options.dsn, transport });
  await crash(Browser);
  const raw = sent.join("\n");
  for (const s of [VIDEO, TITLE, QUERY, "me@example.com", '"infer_ip":"auto"']) assert.ok(raw.includes(s), s);
});

test("a server error report is scrubbed the same way", async () => {
  Node.initWithoutDefaultIntegrations({ ...options, transport, integrations: [Node.nodeContextIntegration()] });
  await crash(Node);
  assert.equal(sent.length, 1);
  check(sent[0]);
});
