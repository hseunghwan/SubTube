import { promises as fs } from "fs";
import path from "path";
import { config } from "./config";
import type { Channel, Settings } from "./types";

export type Tokens = {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // epoch ms
};

type StoreData = {
  tokens?: Tokens;
  channels?: { fetchedAt: number; items: Channel[] };
  selected: string[];
  settings: Settings;
};

const DEFAULTS: StoreData = { selected: [], settings: { hideShorts: true, playMode: "embed" } };

// 목업 모드와 실제 모드의 선택을 섞지 않도록 파일을 나눈다.
function filePath(mock: boolean) {
  return path.join(/* turbopackIgnore: true */ process.cwd(), config.dataDir, mock ? "store.mock.json" : "store.json");
}

let queue: Promise<unknown> = Promise.resolve();

async function read(mock: boolean): Promise<StoreData> {
  try {
    const raw = await fs.readFile(filePath(mock), "utf8");
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      ...DEFAULTS,
      ...parsed,
      settings: { ...DEFAULTS.settings, ...parsed.settings },
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export function loadStore(mock: boolean): Promise<StoreData> {
  return read(mock);
}

// 읽기-수정-쓰기를 직렬화해서 동시 요청이 서로의 변경을 덮어쓰지 않게 한다.
export function updateStore(mock: boolean, fn: (d: StoreData) => void): Promise<StoreData> {
  const run = queue.then(async () => {
    const data = await read(mock);
    fn(data);
    const file = filePath(mock);
    await fs.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
    await fs.rename(tmp, file);
    return data;
  });
  queue = run.catch(() => undefined);
  return run;
}
