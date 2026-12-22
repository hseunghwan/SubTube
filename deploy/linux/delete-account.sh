#!/usr/bin/env bash
# 이메일로 받은 삭제 요청을 처리한다: sudo subtube-delete-account <Google 계정 이메일>
# 계정 파일을 지우고 요청 기록의 사용자 표시를 지울 목록에 올린다(서버가 다시 뜨면서 지운다. 재시작이라 메모리도 비워진다).
# 백업 사본은 최대 6일 남으므로 요청받은 날 처리해야 7일 안에 끝난다. 늦었으면 그 계정이 든 백업도 지운다.
set -euo pipefail
export DATA="${DATA:-/var/lib/subtube}" EMAIL="${1:?사용법: subtube-delete-account <이메일>}"
export ENV_FILE="${ENV_FILE:-/etc/subtube/subtube.env}"
SYSTEMCTL="${SYSTEMCTL:-systemctl}"
trap '"$SYSTEMCTL" start subtube' EXIT
"$SYSTEMCTL" stop subtube
node --input-type=module <<'JS'
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
const { DATA, EMAIL, ENV_FILE } = process.env;
const { OPS_TOKEN } = parseEnv(fs.readFileSync(ENV_FILE, "utf8"));
const users = path.join(DATA, "users");
const found = fs.readdirSync(users).filter((n) => {
  if (!n.endsWith(".json")) return false;
  try {
    return JSON.parse(fs.readFileSync(path.join(users, n), "utf8")).email?.toLowerCase() === EMAIL.trim().toLowerCase();
  } catch {
    return false;
  }
});
if (found.length !== 1) {
  console.error(`계정 ${found.length}개를 찾았습니다. 지우지 않았습니다.`);
  process.exit(1);
}
const ops = path.join(DATA, "ops");
if (OPS_TOKEN && fs.existsSync(ops)) {
  // src/lib/opsLog.ts 의 userTag, forget.json 과 같은 형식
  const tag = "u_" + createHash("sha256").update(found[0].slice(0, -5) + OPS_TOKEN).digest("hex").slice(0, 8);
  const file = path.join(ops, "forget.json");
  const list = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  list[tag] = Date.now();
  fs.writeFileSync(file, JSON.stringify(list), { mode: 0o600 });
  const { uid, gid } = fs.statSync(ops);
  fs.chownSync(file, uid, gid);
}
fs.rmSync(path.join(users, found[0]));
console.log("계정 파일을 지웠습니다.");
JS
