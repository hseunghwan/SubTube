// 사용자 파일(data/users/*.json)의 OAuth 토큰을 AES-256-GCM 으로 암호화해서 저장한다.
// 파일에는 평문 `tokens` 대신 `tokensEnc` 만 남는다. 키는 SUBTUBE_TOKEN_KEY(32바이트, base64 또는 hex),
// 없으면 <data dir>/.token-key 를 만들어 쓴다. 이 모듈은 node 내장 모듈만 써서 `node --test` 로 바로 시험할 수 있다.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { promises as fs, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

export type SealedTokens = { v: 1; iv: string; tag: string; data: string };

const ALG = "aes-256-gcm";

export function parseKey(raw: string): Buffer {
  const s = raw.trim();
  const buf = /^[0-9a-fA-F]{64}$/.test(s) ? Buffer.from(s, "hex") : Buffer.from(s, "base64");
  if (buf.length !== 32) throw new Error("SUBTUBE_TOKEN_KEY 는 32바이트여야 합니다 (openssl rand -base64 32)");
  return buf;
}

/** env 의 키, 없으면 dataDir/.token-key (없으면 새로 만든다). */
export function loadTokenKey(dataDir: string, envValue = process.env.SUBTUBE_TOKEN_KEY): Buffer {
  if (envValue?.trim()) return parseKey(envValue);
  const file = path.join(dataDir, ".token-key");
  try {
    return parseKey(readFileSync(file, "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const key = randomBytes(32);
  writeFileSync(file, key.toString("base64") + "\n", { mode: 0o600, flag: "wx" });
  return key;
}

/** aad 에 사용자 키를 넣어서 다른 사용자 파일로 옮긴 암호문은 풀리지 않게 한다. */
export function seal(value: unknown, key: Buffer, aad: string): SealedTokens {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALG, key, iv);
  cipher.setAAD(Buffer.from(aad));
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return { v: 1, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") };
}

export function open<T>(sealed: SealedTokens, key: Buffer, aad: string): T {
  if (sealed?.v !== 1) throw new Error("알 수 없는 토큰 암호화 형식");
  const decipher = createDecipheriv(ALG, key, Buffer.from(sealed.iv, "base64"));
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(Buffer.from(sealed.tag, "base64"));
  const plain = Buffer.concat([decipher.update(Buffer.from(sealed.data, "base64")), decipher.final()]);
  return JSON.parse(plain.toString("utf8")) as T;
}

type Raw = Record<string, unknown> & { tokens?: unknown; tokensEnc?: SealedTokens };

/** 디스크에서 읽은 JSON → 메모리 형태(평문 tokens). 예전 평문 파일이면 plaintext=true. */
export function decodeRecord<T extends object>(raw: Raw, key: Buffer, aad: string): { data: T; plaintext: boolean } {
  const { tokensEnc, ...rest } = raw;
  if (tokensEnc) return { data: { ...rest, tokens: open(tokensEnc, key, aad) } as T, plaintext: false };
  return { data: rest as T, plaintext: rest.tokens !== undefined };
}

/** 메모리 형태 → 디스크에 쓸 JSON. tokens 는 암호문으로만 남는다. */
export function encodeRecord(data: object, key: Buffer, aad: string): Raw {
  const { tokens, tokensEnc: _drop, ...rest } = data as Raw;
  void _drop;
  return tokens === undefined ? rest : { ...rest, tokensEnc: seal(tokens, key, aad) };
}

/** usersDir 의 평문 토큰 파일을 모두 암호화해서 다시 쓴다. 고친 파일 수를 돌려준다. */
export async function migrateUsersDir(usersDir: string, key: Buffer): Promise<number> {
  let names: string[];
  try {
    names = await fs.readdir(usersDir);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return 0;
    throw e;
  }
  let migrated = 0;
  for (const name of names) {
    const m = /^([\w-]{1,64})\.json$/.exec(name);
    if (!m) continue;
    const file = path.join(usersDir, name);
    let raw: Raw;
    try {
      raw = JSON.parse(await fs.readFile(file, "utf8")) as Raw;
    } catch {
      continue; // 깨진 파일은 store 의 읽기 경로가 기본값으로 다룬다
    }
    if (raw.tokensEnc || raw.tokens === undefined) continue;
    await writeJsonAtomic(file, encodeRecord(raw, key, m[1]));
    migrated++;
  }
  return migrated;
}

export async function writeJsonAtomic(file: string, value: unknown) {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 2), { mode: 0o600 });
  await fs.rename(tmp, file);
}
