import { promises as fs } from "fs";
import path from "path";
import type { Milestone } from "./analytics";
import { config } from "./config";
import { decodeRecord, encodeRecord, loadTokenKey, migrateUsersDir, writeJsonAtomic } from "./tokenVault";
import type { Channel, Settings } from "./types";

export type Tokens = {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // epoch ms
  /** 승인된 범위(공백 구분). 예전 토큰에는 없다. */
  scope?: string;
};

export type StoreData = {
  email?: string;
  tokens?: Tokens;
  channels?: { fetchedAt: number; items: Channel[] };
  /** '나중에 볼' 대신 쓰는 내 비공개 재생목록 ID(YouTube WL 은 API 로 추가할 수 없다) */
  watchLaterPlaylistId?: string;
  /**
   * SubTube 에서 누른 좋아요/싫어요(최근 500개, 오래된 것부터 앞). YouTube 의 내 평가를 매번 조회(getRating)하지 않으려고
   * 여기 기억한다. YouTube 앱에서 직접 누른 평가는 여기 없다.
   */
  ratings?: Record<string, "like" | "dislike">;
  /** 최근 검색어(최신순, 중복 없음, 최대 30개) */
  searchHistory?: string[];
  /** 상단바 아바타: 내 YouTube 채널 썸네일(channels.list mine=true). 채널이 없으면 "" */
  profile?: { picture: string; fetchedAt: number };
  /** 구독하지 않고 직접 추가한 채널. 예전 파일에는 없으므로 기본값 []. */
  extraChannels: Channel[];
  selected: string[];
  settings: Settings;
  /**
   * 계정당 한 번만 보내는 GA 이벤트 중 이미 보낸 것(lib/analytics.ts). 분석을 넣기 전에 만든 계정에는 없고,
   * 그런 계정은 처음 확인할 때 모두 보낸 것으로 친다(예전부터 쓰던 사람의 재생이 '첫 재생'으로 잡히지 않게).
   */
  milestones?: Milestone[];
};

const DEFAULTS: StoreData = { extraChannels: [], selected: [], settings: { playMode: "embed" } };

/** 저장소 키: 목업은 "mock", 실제 모드는 Google 계정 sub. 사용자마다 파일을 나눈다. */
export type StoreKey = string;
export const MOCK_KEY: StoreKey = "mock";

function filePath(key: StoreKey) {
  if (key === MOCK_KEY) return path.join(config.dataDir, "store.mock.json");
  if (!/^[\w-]{1,64}$/.test(key)) throw new Error("잘못된 사용자 키");
  return path.join(config.dataDir, "users", `${key}.json`);
}

/** 사용자별 저장소 도입 전의 단일 파일. 처음 로그인한 허용 사용자의 선택/설정을 옮겨 온다. */
const LEGACY_FILE = () => path.join(config.dataDir, "store.json");

const queues = new Map<StoreKey, Promise<unknown>>();

let tokenKey: Buffer | undefined;
function vaultKey(): Buffer {
  return (tokenKey ??= loadTokenKey(config.dataDir));
}

/** 파일이 없거나 JSON 이 깨졌으면 null. 토큰 복호화 실패(키가 바뀜)는 조용히 넘기지 않고 던진다. */
async function readFile(file: string, aad: StoreKey): Promise<{ data: StoreData; plaintext: boolean } | null> {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    return null;
  }
  const { data: parsed, plaintext } = decodeRecord<Partial<StoreData>>(raw, vaultKey(), aad);
  const settings: Settings & { hideShorts?: unknown } = { ...DEFAULTS.settings, ...parsed.settings };
  // 없앤 'Shorts 숨기기' 설정. 읽을 때 버리므로 다음에 저장할 때 파일에서도 빠진다.
  delete settings.hideShorts;
  return {
    plaintext,
    data: {
      ...DEFAULTS,
      ...parsed,
      extraChannels: Array.isArray(parsed.extraChannels) ? parsed.extraChannels : [],
      settings,
    },
  };
}

async function read(key: StoreKey): Promise<StoreData> {
  return (await readFile(filePath(key), key))?.data ?? structuredClone(DEFAULTS);
}

/** 예전 평문 토큰 파일을 읽으면 그 자리에서 암호화해서 다시 쓴다(한 번만). */
export async function loadStore(key: StoreKey): Promise<StoreData> {
  const found = await readFile(filePath(key), key);
  if (!found) return structuredClone(DEFAULTS);
  if (found.plaintext) await updateStore(key, () => {});
  return found.data;
}

function write(key: StoreKey, data: StoreData) {
  return writeJsonAtomic(filePath(key), encodeRecord(data, vaultKey(), key));
}

// 같은 사용자의 읽기-수정-쓰기를 직렬화해서 동시 요청이 서로의 변경을 덮어쓰지 않게 한다.
export function updateStore(key: StoreKey, fn: (d: StoreData) => void): Promise<StoreData> {
  const prev = queues.get(key) ?? Promise.resolve();
  const run = prev.then(async () => {
    const data = await read(key);
    fn(data);
    await write(key, data);
    return data;
  });
  queues.set(key, run.catch(() => undefined));
  return run;
}

/** 파일이 있는지(처음 로그인한 계정인지 가리는 데 쓴다). */
export async function storeExists(key: StoreKey): Promise<boolean> {
  return fs.access(filePath(key)).then(
    () => true,
    () => false,
  );
}

/** 계정 연결 해제: 그 사용자의 파일(토큰, 구독 목록, 선택, 설정, 검색어)을 지운다. */
export function deleteStore(key: StoreKey): Promise<void> {
  const prev = queues.get(key) ?? Promise.resolve();
  const run = prev.then(() => fs.rm(filePath(key), { force: true }));
  queues.set(key, run.catch(() => undefined));
  return run;
}

/** 사용자 파일이 없으면 예전 단일 저장소의 선택/설정/구독 목록을 가져온다(토큰은 옮기지 않음). */
export async function migrateLegacy(key: StoreKey): Promise<void> {
  if (await readFile(filePath(key), key)) return;
  const legacy = (await readFile(LEGACY_FILE(), "legacy"))?.data;
  if (!legacy) return;
  await updateStore(key, (d) => {
    d.selected = legacy.selected;
    d.settings = legacy.settings;
    d.channels = legacy.channels;
  });
  await fs.rename(LEGACY_FILE(), `${LEGACY_FILE()}.migrated`).catch(() => undefined);
}

/** 서버 시작 때 한 번: data/users 의 평문 토큰 파일을 모두 암호화한다. */
export function encryptExistingTokens(): Promise<number> {
  return migrateUsersDir(path.join(config.dataDir, "users"), vaultKey());
}

/** 구독 목록 뒤에 직접 추가한 채널을 붙인다. 나중에 구독한 채널은 구독 쪽으로만 보인다. */
export function mergeChannels(subscriptions: Channel[], extra: Channel[]): Channel[] {
  const subIds = new Set(subscriptions.map((c) => c.id));
  return [...subscriptions, ...extra.filter((c) => !subIds.has(c.id)).map((c) => ({ ...c, extra: true }))];
}
