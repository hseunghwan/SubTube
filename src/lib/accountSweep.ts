import type { StoreData, StoreKey, Tokens } from "./store";

/*
 * Google 에서 권한을 철회한 계정을 찾아 지운다. 철회는 우리에게 알려 주지 않으므로 직접 확인해야 한다
 * (YouTube API 정책 III.D.2.3: 토큰이 아직 유효한지 주기적으로 확인하고, 갱신할 수 없으면 데이터를 지운다).
 *
 *   1. 계정마다 12시간에 한 번 리프레시 토큰을 갱신해 본다. invalid_grant 면 authLostAt 을 적는다(google.ts).
 *      이때부터 로그아웃된 것으로 보이고 새 백업에 들어가지 않는다.
 *   2. 3일 안에 다시 로그인하거나 토큰이 다시 통하면 authLostAt 을 지우고 그대로 쓴다.
 *   3. 3일이 지나면 한 번 더 확인해서 여전히 invalid_grant 일 때만 계정을 지운다.
 *
 * 네트워크 오류, 시간 초과, 5xx, 다른 OAuth 오류로는 표시도 삭제도 하지 않고 다음 차례에 다시 본다.
 * 걸리는 시간: 철회 → 확인 최대 13시간(12시간 + 한 시간 간격) → 유예 3일 + 최대 1시간 = 3일 14시간 안에 삭제.
 */
export const CHECK_EVERY_MS = 12 * 3600_000;
export const GRACE_MS = 3 * 24 * 3600_000;
export const SWEEP_EVERY_MS = 3600_000;

export type SweepDeps = {
  list: () => Promise<StoreKey[]>;
  read: (key: StoreKey) => Promise<StoreData | null>;
  check: (key: StoreKey, tokens?: Tokens) => Promise<"ok" | "rejected">;
  remove: (key: StoreKey, cond: (d: StoreData) => boolean) => Promise<boolean>;
};

export class AccountSweeper {
  private checkedAt = new Map<StoreKey, number>();
  private readonly deps: SweepDeps;
  constructor(deps: SweepDeps) {
    this.deps = deps;
  }

  /** 지운 계정 수와 확인하지 못한 계정 수. */
  async sweep(now = Date.now()): Promise<{ deleted: number; failed: number }> {
    const keys = await this.deps.list();
    for (const k of this.checkedAt.keys()) if (!keys.includes(k)) this.checkedAt.delete(k);
    let deleted = 0;
    let failed = 0;
    for (const key of keys) {
      try {
        const d = await this.deps.read(key);
        if (!d) continue; // 읽을 수 없는 파일은 판단하지 않는다
        const lostAt = d.authLostAt;
        const expired = lostAt !== undefined && now - lostAt >= GRACE_MS;
        if (!expired && now - (this.checkedAt.get(key) ?? -Infinity) < CHECK_EVERY_MS) continue;
        const state = await this.deps.check(key, d.tokens);
        this.checkedAt.set(key, now);
        if (!expired || state !== "rejected") continue;
        // 확인하는 사이 다시 로그인했으면 authLostAt 이 없어지므로 지우지 않는다.
        if (await this.deps.remove(key, (cur) => cur.authLostAt === lostAt)) {
          this.checkedAt.delete(key);
          deleted++;
        }
      } catch {
        failed++; // 확인하지 못한 계정은 그대로 두고 다음 차례에 다시 본다
      }
    }
    return { deleted, failed };
  }
}
