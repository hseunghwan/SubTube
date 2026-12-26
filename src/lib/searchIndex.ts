// 서버 검색 색인: 고른 채널들의 업로드 영상(제목·채널명·설명)을 SQLite 파일 하나(node:sqlite, 새 네이티브 의존성 없음)에 둔다.
// 모든 사용자가 함께 쓰는 공개 데이터라 같은 채널은 한 번만 저장한다. 사용자 비밀(토큰, 검색어)은 넣지 않는다.
// node 내장 모듈만 써서 `node --test` 로 바로 시험할 수 있다.
//
// 매칭은 searchText.ts 의 규칙을 그대로 SQL 로 옮긴 것이다: 정규화한 제목·채널명(head)과 설명(body)에 낱말이
// 모두 들어 있으면 맞는다(instr, 부분 문자열). 제목·채널명에서 모두 맞은 것(g=0)을 설명까지 봐야 맞는 것(g=1)보다
// 앞에 두고, 같은 묶음 안에서는 최신순이다. 사용자 한 명의 채널 범위(channel_id 색인)만 훑으므로 전체 색인 크기와
// 상관없이 그 사용자 채널의 영상 수만큼만 읽는다.
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { compact } from "./searchText.ts";

/** 칩과 같은 이름. video: 일반 영상, short: Shorts, live: 라이브(지난 방송 포함). */
export type IndexKind = "video" | "short" | "live";
export const INDEX_KINDS: IndexKind[] = ["video", "short", "live"];

export type IndexInput = {
  id: string;
  channelId: string;
  channelTitle: string;
  title: string;
  publishedAt: string;
  description?: string;
};

export type IndexedVideo = IndexInput & { kind: IndexKind; description: string };

export type SourceRow = {
  channelId: string;
  kind: IndexKind;
  pageToken: string | null;
  /** 이번 회차에 받은 영상 수(채널 상한 비교용) */
  fetched: number;
  /** 진행 중인 회차를 시작한 시각. null 이면 쉬는 중 */
  cycleStartedAt: number | null;
  /** 마지막으로 끝까지(또는 상한까지) 받은 시각. null 이면 아직 한 번도 끝나지 않음 */
  completedAt: number | null;
};

export type SearchQuery = {
  channelIds: string[];
  terms: string[];
  kind: IndexKind | "all";
  cursor?: string | null;
  limit: number;
};

export type SearchResult = { videos: IndexedVideo[]; total: number; nextCursor: string | null };

/** 설명은 앞부분만 둔다(뒤쪽은 대개 링크·해시태그 목록). 디스크를 아끼려는 값이다. */
export const DESCRIPTION_CHARS = 2000;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS videos (
  id TEXT NOT NULL UNIQUE,
  channel_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  published_at TEXT NOT NULL,
  title TEXT NOT NULL,
  channel_title TEXT NOT NULL,
  description TEXT NOT NULL,
  head TEXT NOT NULL,
  body TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS videos_channel ON videos (channel_id, kind, fetched_at);
CREATE INDEX IF NOT EXISTS videos_fetched ON videos (fetched_at);
CREATE TABLE IF NOT EXISTS channels (id TEXT PRIMARY KEY, wanted_at INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS sources (
  channel_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  page_token TEXT,
  fetched INTEGER NOT NULL DEFAULT 0,
  cycle_started_at INTEGER,
  completed_at INTEGER,
  retry_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (channel_id, kind)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID;
`;

const SOURCE_COLS = "channel_id, kind, page_token, fetched, cycle_started_at, completed_at";
type RawSource = {
  channel_id: string;
  kind: IndexKind;
  page_token: string | null;
  fetched: number;
  cycle_started_at: number | null;
  completed_at: number | null;
};
const toSource = (r: RawSource): SourceRow => ({
  channelId: r.channel_id,
  kind: r.kind,
  pageToken: r.page_token,
  fetched: r.fetched,
  cycleStartedAt: r.cycle_started_at,
  completedAt: r.completed_at,
});

export const searchCursor = (g: number, v: { publishedAt: string; id: string }) => `${g}|${v.publishedAt}|${v.id}`;

function parseCursor(c: string): [number, string, string] | null {
  const m = /^([01])\|([^|]{1,40})\|([\w-]{1,40})$/.exec(c);
  return m ? [Number(m[1]), m[2], m[3]] : null;
}

const iso = (s: string) => {
  const t = Date.parse(s);
  return Number.isNaN(t) ? s : new Date(t).toISOString();
};

export class SearchIndex {
  readonly db: DatabaseSync;

  /** file: 파일 경로 또는 ":memory:"(시험용). */
  constructor(file: string) {
    this.db = new DatabaseSync(file);
    // WAL: 검색(읽기)과 백필(쓰기)이 서로 막지 않는다. 페이지 캐시는 8 MB 로 묶는다(1 GB 서버).
    this.db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA cache_size=-8000; PRAGMA temp_store=MEMORY;");
    this.db.exec(SCHEMA);
  }

  close() {
    this.db.close();
  }

  private tx<T>(fn: () => T): T {
    this.db.exec("BEGIN");
    try {
      const r = fn();
      this.db.exec("COMMIT");
      return r;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }

  /**
   * 영상을 넣거나 고친다. from: "playlist" 는 업로드 재생목록(종류가 확실), "rss" 는 RSS(라이브 여부를 모른다:
   * 이미 라이브로 알고 있는 영상은 라이브로 둔다).
   */
  upsert(videos: { v: IndexInput; kind: IndexKind }[], fetchedAt: number, from: "playlist" | "rss") {
    if (videos.length) this.tx(() => this.write(videos, fetchedAt, from));
  }

  private write(videos: { v: IndexInput; kind: IndexKind }[], fetchedAt: number, from: "playlist" | "rss") {
    const kindExpr = from === "rss" ? "CASE WHEN videos.kind = 'live' THEN 'live' ELSE excluded.kind END" : "excluded.kind";
    const stmt = this.db.prepare(
      `INSERT INTO videos (id, channel_id, kind, published_at, title, channel_title, description, head, body, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET channel_id = excluded.channel_id, kind = ${kindExpr},
         published_at = excluded.published_at, title = excluded.title, channel_title = excluded.channel_title,
         description = excluded.description, head = excluded.head, body = excluded.body, fetched_at = excluded.fetched_at`,
    );
    for (const { v, kind } of videos) {
      const description = (v.description ?? "").slice(0, DESCRIPTION_CHARS);
      stmt.run(
        v.id,
        v.channelId,
        kind,
        iso(v.publishedAt),
        v.title,
        v.channelTitle,
        description,
        `${compact(v.title)}\n${compact(v.channelTitle)}`,
        compact(description),
        fetchedAt,
      );
    }
  }

  /** 색인에 있는 영상의 채널. 없으면 null. */
  channelOf(videoId: string): { id: string; title: string } | null {
    const r = this.db.prepare("SELECT channel_id, channel_title FROM videos WHERE id = ?").get(videoId) as
      | { channel_id: string; channel_title: string }
      | undefined;
    return r ? { id: r.channel_id, title: r.channel_title } : null;
  }

  search(q: SearchQuery): SearchResult {
    if (!q.terms.length || !q.channelIds.length) return { videos: [], total: 0, nextCursor: null };
    const params: SQLInputValue[] = [];
    const inHead = q.terms.map(() => "instr(head, ?) > 0");
    const inAny = q.terms.map(() => "(instr(head, ?) > 0 OR instr(body, ?) > 0)");
    // 매개변수 순서는 SQL 에 나오는 순서와 같아야 한다.
    params.push(...q.terms);
    params.push(JSON.stringify(q.channelIds));
    let where = "channel_id IN (SELECT value FROM json_each(?))";
    if (q.kind !== "all") {
      where += " AND kind = ?";
      params.push(q.kind);
    }
    where += ` AND ${inAny.join(" AND ")}`;
    for (const t of q.terms) params.push(t, t);
    let after = "";
    const c = q.cursor ? parseCursor(q.cursor) : null;
    if (c) {
      after = "WHERE m.g > ? OR (m.g = ? AND (m.p < ? OR (m.p = ? AND m.id < ?)))";
      params.push(c[0], c[0], c[1], c[1], c[2]);
    }
    params.push(q.limit + 1);
    const sql = `
      WITH m AS MATERIALIZED (
        SELECT rowid AS r, id, published_at AS p, CASE WHEN ${inHead.join(" AND ")} THEN 0 ELSE 1 END AS g
        FROM videos WHERE ${where}
      )
      SELECT v.id, v.channel_id, v.channel_title, v.title, v.published_at, v.description, v.kind, m.g,
        (SELECT count(*) FROM m) AS total
      FROM m JOIN videos v ON v.rowid = m.r
      ${after}
      ORDER BY m.g, m.p DESC, m.id DESC
      LIMIT ?`;
    const rows = this.db.prepare(sql).all(...params) as {
      id: string;
      channel_id: string;
      channel_title: string;
      title: string;
      published_at: string;
      description: string;
      kind: IndexKind;
      g: number;
      total: number;
    }[];
    const more = rows.length > q.limit;
    const page = rows.slice(0, q.limit);
    const videos = page.map(
      (r): IndexedVideo => ({
        id: r.id,
        channelId: r.channel_id,
        channelTitle: r.channel_title,
        title: r.title,
        publishedAt: r.published_at,
        description: r.description,
        kind: r.kind,
      }),
    );
    const last = page.at(-1);
    // 커서 뒤가 비어 있으면 total 을 셀 행이 없다. 첫 페이지의 값만 화면에 쓴다.
    return { videos, total: rows[0]?.total ?? 0, nextCursor: more && last ? searchCursor(last.g, videos.at(-1)!) : null };
  }

  /** 사용자가 피드·검색에서 이 채널들을 썼다. 처음 보는 채널은 백필 대상이 된다. */
  want(channelIds: string[], now: number) {
    if (!channelIds.length) return;
    const ch = this.db.prepare(
      "INSERT INTO channels (id, wanted_at) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET wanted_at = excluded.wanted_at",
    );
    const src = this.db.prepare("INSERT OR IGNORE INTO sources (channel_id, kind) VALUES (?, ?)");
    this.tx(() => {
      for (const id of channelIds) {
        ch.run(id, now);
        for (const k of INDEX_KINDS) src.run(id, k);
      }
    });
  }

  /** 옛 영상이 다 들어 있지 않은 채널(처음 백필 전이거나, 30일 안에 다시 받지 못해 정리로 빠짐). 화면의 '준비 중' 안내. */
  pendingChannels(channelIds: string[]): string[] {
    if (!channelIds.length) return [];
    const rows = this.db
      .prepare(
        `SELECT DISTINCT channel_id FROM sources WHERE channel_id IN (SELECT value FROM json_each(?)) AND completed_at IS NULL`,
      )
      .all(JSON.stringify(channelIds)) as { channel_id: string }[];
    return rows.map((r) => r.channel_id);
  }

  /**
   * 다음에 받을 소스(채널×종류) 하나. 진행 중인 회차 → 30일 정리가 가까운 다시 받기(완료가 urgentBefore 보다 오래됨) →
   * 옛 영상이 다 없는 채널(처음이거나 30일 정리로 빠짐, 최근에 쓴 채널부터) → 다시 받을 때가 된 채널(오래된 것부터) 순서이고, 한 채널 안에서는 일반 영상 → Shorts → 라이브 순이다. 실패해서 쉬는 중(retry_at)인 것은 건너뛴다.
   */
  nextSource(now: number, refreshBefore: number, urgentBefore = 0): SourceRow | null {
    const r = this.db
      .prepare(
        `SELECT ${SOURCE_COLS.split(", ").map((c) => `s.${c}`).join(", ")} FROM sources s JOIN channels c ON c.id = s.channel_id
         WHERE s.retry_at <= ? AND (s.cycle_started_at IS NOT NULL OR s.completed_at IS NULL OR s.completed_at < ?)
         ORDER BY s.cycle_started_at IS NULL,
           CASE WHEN s.completed_at < ? THEN 0 WHEN s.completed_at IS NULL THEN 1 ELSE 2 END,
           coalesce(s.cycle_started_at, s.completed_at, 0),
           c.wanted_at DESC, s.channel_id, CASE s.kind WHEN 'video' THEN 0 WHEN 'short' THEN 1 ELSE 2 END
         LIMIT 1`,
      )
      .get(now, refreshBefore, urgentBefore) as RawSource | undefined;
    return r ? toSource(r) : null;
  }

  getSource(channelId: string, kind: IndexKind): SourceRow | null {
    const r = this.db.prepare(`SELECT ${SOURCE_COLS} FROM sources WHERE channel_id = ? AND kind = ?`).get(channelId, kind) as
      | RawSource
      | undefined;
    return r ? toSource(r) : null;
  }

  startCycle(s: SourceRow, now: number) {
    this.db
      .prepare("UPDATE sources SET cycle_started_at = ?, page_token = NULL, fetched = 0 WHERE channel_id = ? AND kind = ?")
      .run(now, s.channelId, s.kind);
  }

  /** 한 페이지를 받았다. 끝났으면(done) 이번 회차에 다시 보이지 않은 영상(삭제·비공개·상한 밖)을 지운다. */
  savePage(s: SourceRow, videos: IndexInput[], nextPageToken: string | undefined, done: boolean, now: number) {
    this.tx(() => {
      this.write(
        videos.map((v) => ({ v, kind: s.kind })),
        now,
        "playlist",
      );
      if (!done) {
        this.db
          .prepare("UPDATE sources SET page_token = ?, fetched = fetched + ?, retry_at = 0 WHERE channel_id = ? AND kind = ?")
          .run(nextPageToken ?? null, videos.length, s.channelId, s.kind);
        return;
      }
      const started = this.getSource(s.channelId, s.kind)?.cycleStartedAt ?? now;
      this.db.prepare("DELETE FROM videos WHERE channel_id = ? AND kind = ? AND fetched_at < ?").run(s.channelId, s.kind, started);
      this.db
        .prepare(
          `UPDATE sources SET page_token = NULL, fetched = fetched + ?, cycle_started_at = NULL, completed_at = ?, retry_at = 0
           WHERE channel_id = ? AND kind = ?`,
        )
        .run(videos.length, now, s.channelId, s.kind);
    });
  }

  /** 받다가 실패했다. 받은 자리(page_token)는 그대로 두고 retryAt 까지 쉰다. */
  deferSource(s: SourceRow, retryAt: number) {
    this.db.prepare("UPDATE sources SET retry_at = ? WHERE channel_id = ? AND kind = ?").run(retryAt, s.channelId, s.kind);
  }

  /**
   * 오래된 데이터를 지운다. YouTube API 정책상 API 로 받은 데이터는 30일 넘게 두지 않으므로 그보다 먼저 다시 받지
   * 못한 영상은 버리고(maxAgeMs), 오랫동안 아무도 쓰지 않은 채널(unwantedMs)은 통째로 지운다.
   */
  purge(now: number, maxAgeMs: number, unwantedMs: number): { videos: number; channels: number; reopened: number } {
    return this.tx(() => {
      const gone = this.db.prepare("SELECT id FROM channels WHERE wanted_at < ?").all(now - unwantedMs) as { id: string }[];
      for (const { id } of gone) {
        this.db.prepare("DELETE FROM videos WHERE channel_id = ?").run(id);
        this.db.prepare("DELETE FROM sources WHERE channel_id = ?").run(id);
        this.db.prepare("DELETE FROM channels WHERE id = ?").run(id);
      }
      // 30일 안에 다시 받지 못한 영상을 지운다. 그 소스는 옛 영상이 빠졌으므로 '완료'를 풀어 '준비 중' 안내가 뜨고
      // 다시 받게 한다(풀지 않으면 영상만 사라지고 안내도 없이 25일 뒤까지 기다린다).
      const hit = this.db
        .prepare("SELECT DISTINCT channel_id, kind FROM videos WHERE fetched_at < ?")
        .all(now - maxAgeMs) as { channel_id: string; kind: IndexKind }[];
      const old = this.db.prepare("DELETE FROM videos WHERE fetched_at < ?").run(now - maxAgeMs);
      const reopen = this.db.prepare("UPDATE sources SET completed_at = NULL WHERE channel_id = ? AND kind = ?");
      for (const h of hit) reopen.run(h.channel_id, h.kind);
      return { videos: Number(old.changes), channels: gone.length, reopened: hit.length };
    });
  }

  getMeta(k: string): string | null {
    const r = this.db.prepare("SELECT v FROM meta WHERE k = ?").get(k) as { v: string } | undefined;
    return r?.v ?? null;
  }

  setMeta(k: string, v: string) {
    this.db.prepare("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").run(k, v);
  }

  stats(): { videos: number; channels: number; pendingChannels: number } {
    const one = (sql: string) => Number((this.db.prepare(sql).get() as { n: number }).n);
    return {
      videos: one("SELECT count(*) AS n FROM videos"),
      channels: one("SELECT count(*) AS n FROM channels"),
      pendingChannels: one("SELECT count(DISTINCT channel_id) AS n FROM sources WHERE completed_at IS NULL"),
    };
  }
}
