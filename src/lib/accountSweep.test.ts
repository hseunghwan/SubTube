// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { test } from "node:test";
import { AccountSweeper, CHECK_EVERY_MS, GRACE_MS, SWEEP_EVERY_MS } from "./accountSweep.ts";
import type { StoreData } from "./store.ts";

const HOUR = 3600_000;
const DAY = 24 * HOUR;
type Google = "ok" | "rejected" | "error";

/** 계정 하나와, 그 토큰에 google 처럼 답하는 가짜 저장소. */
function setup(initial: Google = "ok") {
  const s = { google: initial, now: 0, checks: 0, file: { selected: [], tokens: { refreshToken: "a" } } as unknown as StoreData | null };
  const sweeper = new AccountSweeper({
    list: async () => (s.file ? ["1"] : []),
    read: async () => (s.file ? structuredClone(s.file) : null),
    check: async () => {
      s.checks++;
      if (s.google === "error") throw new Error("fetch failed");
      if (s.google === "ok") delete s.file!.authLostAt;
      else s.file!.authLostAt ??= s.now;
      return s.google;
    },
    remove: async (_k, cond) => {
      if (!s.file || !cond(s.file)) return false;
      s.file = null;
      return true;
    },
  });
  /** t 까지 한 시간마다 돌린다. */
  const until = async (t: number) => {
    for (; s.now <= t && s.file; s.now += SWEEP_EVERY_MS) await sweeper.sweep(s.now);
  };
  return { s, sweeper, until };
}

test("a revoked account is deleted within 3 days 14 hours, and never before the 3-day grace", async () => {
  const { s, until } = setup();
  await until(0); // 방금 확인했다
  s.google = "rejected";
  const revokedAt = 1; // 확인 직후 철회(가장 늦게 알아채는 경우)
  await until(10 * DAY);
  assert.equal(s.file, null);
  const took = s.now - SWEEP_EVERY_MS - revokedAt;
  assert.ok(took >= GRACE_MS, `${took / HOUR}h`);
  assert.ok(took <= CHECK_EVERY_MS + SWEEP_EVERY_MS + GRACE_MS + SWEEP_EVERY_MS, `${took / HOUR}h`);
  assert.ok(took < 7 * DAY);
});

test("one rejection does not delete: the account survives if Google accepts the token again or the user signs in", async () => {
  const { s, until } = setup("rejected");
  await until(DAY);
  assert.equal(s.file!.authLostAt, 0);
  s.google = "ok";
  await until(2 * DAY);
  assert.equal(s.file!.authLostAt, undefined);
  await until(20 * DAY);
  assert.ok(s.file);
});

test("the last check decides: a network error at the end of the grace keeps the account", async () => {
  const { s, until } = setup("rejected");
  await until(2 * DAY);
  s.google = "error";
  await until(30 * DAY);
  assert.ok(s.file, "확인하지 못하면 지우지 않는다");
  s.google = "rejected";
  await until(31 * DAY);
  assert.equal(s.file, null);
});

test("network errors alone never mark or delete an account", async () => {
  const { s, until } = setup("error");
  await until(30 * DAY);
  assert.equal(s.file!.authLostAt, undefined);
});

test("signing in again while the last check is running keeps the account", async () => {
  const { s } = setup();
  s.file!.authLostAt = 0;
  const sweeper = new AccountSweeper({
    list: async () => ["1"],
    read: async () => structuredClone(s.file),
    check: async () => {
      delete s.file!.authLostAt; // 이 사이 로그인 콜백이 새 토큰을 저장했다
      return "rejected";
    },
    remove: async (_k, cond) => {
      if (!cond(s.file!)) return false;
      s.file = null;
      return true;
    },
  });
  assert.deepEqual(await sweeper.sweep(GRACE_MS), { deleted: 0, failed: 0 });
  assert.ok(s.file);
});

test("healthy accounts are checked every 12 hours, unreadable files are left alone", async () => {
  const { s, until } = setup();
  await until(DAY - 1);
  assert.equal(s.checks, 2);
  const sweeper = new AccountSweeper({
    list: async () => ["1"],
    read: async () => null,
    check: async () => assert.fail("확인하지 않는다"),
    remove: async () => assert.fail("지우지 않는다"),
  });
  assert.deepEqual(await sweeper.sweep(), { deleted: 0, failed: 0 });
});
