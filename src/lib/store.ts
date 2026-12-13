import { promises as fs } from "fs";
import path from "path";
import { config } from "./config";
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
  /** 최근 검색어(최신순, 중복 없음, 최대 30개) */
  searchHistory?: string[];
  /** 상단바 아바타: 내 YouTube 채널 썸네일(channels.list mine=true). 채널이 없으면 "" */
  profile?: { picture: string; fetchedAt: number };
  /** 구독하지 않고 직접 추가한 채널. 예전 파일에는 없으므로 기본값 []. */
  extraChannels: Channel[];
  selected: string[];
  settings: Settings;
};

const DEFAULTS: StoreData = { extraChannels: [], selected: [], settings: { hideShorts: true, playMode: "embed" } };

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

async function readFile(file: string): Promise<StoreData | null> {
  try {
    const parsed = JSON.parse(await fs.readFile(file, "utf8")) as Partial<StoreData>;
    return {
      ...DEFAULTS,
      ...parsed,
      extraChannels: Array.isArray(parsed.extraChannels) ? parsed.extraChannels : [],
      settings: { ...DEFAULTS.settings, ...parsed.settings },
    };
  } catch {
    return null;
  }
}

async function read(key: StoreKey): Promise<StoreData> {
  return (await readFile(filePath(key))) ?? structuredClone(DEFAULTS);
}

export function loadStore(key: StoreKey): Promise<StoreData> {
  return read(key);
}

async function write(file: string, data: StoreData) {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  await fs.rename(tmp, file);
}

// 같은 사용자의 읽기-수정-쓰기를 직렬화해서 동시 요청이 서로의 변경을 덮어쓰지 않게 한다.
export function updateStore(key: StoreKey, fn: (d: StoreData) => void): Promise<StoreData> {
  const prev = queues.get(key) ?? Promise.resolve();
  const run = prev.then(async () => {
    const data = await read(key);
    fn(data);
    await write(filePath(key), data);
    return data;
  });
  queues.set(key, run.catch(() => undefined));
  return run;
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
  if (await readFile(filePath(key))) return;
  const legacy = await readFile(LEGACY_FILE());
  if (!legacy) return;
  await updateStore(key, (d) => {
    d.selected = legacy.selected;
    d.settings = legacy.settings;
    d.channels = legacy.channels;
  });
  await fs.rename(LEGACY_FILE(), `${LEGACY_FILE()}.migrated`).catch(() => undefined);
}

/** 구독 목록 뒤에 직접 추가한 채널을 붙인다. 나중에 구독한 채널은 구독 쪽으로만 보인다. */
export function mergeChannels(subscriptions: Channel[], extra: Channel[]): Channel[] {
  const subIds = new Set(subscriptions.map((c) => c.id));
  return [...subscriptions, ...extra.filter((c) => !subIds.has(c.id)).map((c) => ({ ...c, extra: true }))];
}
