// 검색 색인의 디스크·메모리·검색 시간을 가짜 데이터로 잰다(운영 데이터를 쓰지 않는다).
//   node scripts/search-bench.mjs [채널 수=1000] [채널당 영상 수=300]
// 넣기가 끝나면 새 프로세스에서 파일을 열고 검색만 해서 평소(서버 재시작 뒤) 메모리를 따로 잰다.
// 설명 길이는 0~2,000자(평균 약 700자) 한국어·영문 섞음. 사용자 한 명이 고른 채널 50개·200개로 검색한다.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { SearchIndex } from "../src/lib/searchIndex.ts";
import { queryTerms } from "../src/lib/searchText.ts";

const queryOnly = process.argv[2] === "--query";
const CHANNELS = Number(process.argv[queryOnly ? 4 : 2] ?? 1000);
const PER = Number(process.argv[queryOnly ? 5 : 3] ?? 300);
const WORDS = "핵심 개념 최신 동향 자주 하는 실수 입문 가이드 심화 분석 리서치 AI 경제 브리핑 과학 역사 디자인 요리 게임 음악 리뷰 강의 노트 부록 자료 정리 요약 실무 튜토리얼 news update review".split(" ");
let seed = 1;
const rnd = (n) => ((seed = (seed * 1103515245 + 12345) >>> 0) % n);
const text = (n) => Array.from({ length: n }, () => WORDS[rnd(WORDS.length)]).join(" ");
const mb = (b) => `${(b / 1024 / 1024).toFixed(1)} MB`;

function queries(ix) {
  for (const n of [50, 200]) {
    const channelIds = Array.from({ length: n }, (_, i) => `UC${String(i * Math.floor(CHANNELS / n)).padStart(22, "0")}`);
    for (const q of ["핵심개념", "리서치 AI", "부록", "zz없는말"]) {
      const terms = queryTerms(q);
      const times = [];
      let total = 0;
      for (let k = 0; k < 5; k++) {
        const s = performance.now();
        total = ix.search({ channelIds, terms, kind: "all", limit: 30 }).total;
        times.push(performance.now() - s);
      }
      times.sort((a, b) => a - b);
      console.log(`channels=${n} (${n * PER} videos) q="${q}" total=${total} median=${times[2].toFixed(0)}ms max=${times[4].toFixed(0)}ms`);
    }
  }
  const mu = process.memoryUsage();
  console.log(`after queries: rss=${mb(mu.rss)} heapUsed=${mb(mu.heapUsed)} (process total, includes node itself)`);
  ix.close();
}

if (queryOnly) {
  const rss0 = process.memoryUsage().rss;
  const ix = new SearchIndex(process.argv[3]);
  queries(ix);
  console.log(`query-only process: rss grew ${mb(process.memoryUsage().rss - rss0)} after opening the index and searching`);
  process.exit(0);
}

const dir = mkdtempSync(path.join(tmpdir(), "subtube-search-bench-"));
const file = path.join(dir, "search.db");
const ix = new SearchIndex(file);
const rss0 = process.memoryUsage().rss;
const now = Date.now();
const t0 = performance.now();
for (let c = 0; c < CHANNELS; c++) {
  const channelId = `UC${String(c).padStart(22, "0")}`;
  const rows = Array.from({ length: PER }, (_, i) => ({
    kind: i % 5 === 0 ? "short" : "video",
    v: {
      id: `v${c}_${i}`,
      channelId,
      channelTitle: `${text(2)} 채널 ${c}`,
      title: `${text(6)} ${i}편`,
      publishedAt: new Date(now - i * 86_400_000 - c * 60_000).toISOString(),
      // 설명 길이: 0~2,000자, 짧은 설명이 더 많게(제곱 분포)
      description: text(Math.floor((rnd(1000) / 1000) ** 2 * 450)),
    },
  }));
  ix.upsert(rows, now, "playlist");
}
ix.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
const insertMs = performance.now() - t0;
const size = statSync(file).size;
console.log(`rows=${CHANNELS * PER} insert=${(insertMs / 1000).toFixed(1)}s file=${mb(size)} rss+${mb(process.memoryUsage().rss - rss0)}`);

ix.close();
console.log("--- new process, search only ---");
process.stdout.write(execFileSync(process.execPath, [new URL(import.meta.url).pathname, "--query", file, String(CHANNELS), String(PER)], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
rmSync(dir, { recursive: true, force: true });
