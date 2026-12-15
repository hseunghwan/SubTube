// node --test src/lib/*.test.ts  (npm test)
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, mkdir, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { decodeRecord, encodeRecord, loadTokenKey, migrateUsersDir, open, parseKey, seal } from "./tokenVault.ts";

const tokens = { accessToken: "ya29.access", refreshToken: "1//refresh-token-value", expiresAt: 123, scope: "openid" };
const key = randomBytes(32);

test("seal/open round trip, ciphertext hides the token", () => {
  const s = seal(tokens, key, "user1");
  assert.ok(!JSON.stringify(s).includes("refresh-token-value"));
  assert.deepEqual(open(s, key, "user1"), tokens);
});

test("wrong key or another user's aad fails", () => {
  const s = seal(tokens, key, "user1");
  assert.throws(() => open(s, randomBytes(32), "user1"));
  assert.throws(() => open(s, key, "user2"));
});

test("encodeRecord drops plaintext tokens; decodeRecord restores them", () => {
  const data = { email: "a@b.c", tokens, selected: ["x"] };
  const disk = encodeRecord(data, key, "u");
  assert.equal(disk.tokens, undefined);
  assert.ok(disk.tokensEnc);
  assert.ok(!JSON.stringify(disk).includes("ya29"));
  const back = decodeRecord<typeof data>(JSON.parse(JSON.stringify(disk)), key, "u");
  assert.equal(back.plaintext, false);
  assert.deepEqual(back.data, data);
});

test("decodeRecord flags old plaintext files, and files without tokens are not plaintext", () => {
  assert.equal(decodeRecord({ tokens, selected: [] }, key, "u").plaintext, true);
  assert.equal(decodeRecord({ selected: [] }, key, "u").plaintext, false);
  assert.equal(encodeRecord({ selected: [] }, key, "u").tokensEnc, undefined);
});

test("migrateUsersDir encrypts plaintext files once and leaves others alone", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "subtube-users-"));
  await writeFile(path.join(dir, "111.json"), JSON.stringify({ email: "a@b.c", tokens, selected: ["c1"] }));
  await writeFile(path.join(dir, "222.json"), JSON.stringify({ selected: [] }));
  await writeFile(path.join(dir, "broken.json"), "{not json");
  await writeFile(path.join(dir, "notes.txt"), "ignore me");
  assert.equal(await migrateUsersDir(dir, key), 1);
  const text = await readFile(path.join(dir, "111.json"), "utf8");
  assert.ok(!text.includes("refresh-token-value"));
  const { data } = decodeRecord<{ tokens: typeof tokens; selected: string[] }>(JSON.parse(text), key, "111");
  assert.deepEqual(data.tokens, tokens);
  assert.deepEqual(data.selected, ["c1"]);
  assert.equal((await stat(path.join(dir, "111.json"))).mode & 0o777, 0o600);
  assert.equal(await migrateUsersDir(dir, key), 0);
  assert.equal(await migrateUsersDir(path.join(dir, "missing"), key), 0);
});

test("key from env (base64 or hex), else generated once in the data dir", async () => {
  assert.equal(parseKey(key.toString("base64")).length, 32);
  assert.deepEqual(parseKey(key.toString("hex")), key);
  assert.throws(() => parseKey("short"));
  const dir = await mkdtemp(path.join(tmpdir(), "subtube-data-"));
  await mkdir(dir, { recursive: true });
  const k1 = loadTokenKey(dir, "");
  const k2 = loadTokenKey(dir, "");
  assert.deepEqual(k1, k2);
  assert.equal((await stat(path.join(dir, ".token-key"))).mode & 0o777, 0o600);
  assert.deepEqual(loadTokenKey(dir, key.toString("base64")), key);
});
