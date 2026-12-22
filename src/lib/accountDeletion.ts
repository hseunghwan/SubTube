import { forgetAppCodes } from "./appLogin";
import { forgetSearchUser, searchUsers } from "./search";
import { forgetRate, pruneRates } from "./session";
import { deleteStore, deleteStoreIf, MOCK_KEY, storeExists, type StoreData, type StoreKey } from "./store";
import { forgetPlaylistUser, playlistUsers, prunePlaylistMemory } from "./ytwrite";

/*
 * 계정 삭제. 앱의 '연결 해제 및 데이터 삭제'와 권한 철회 뒤 자동 삭제(lib/accountSweep.ts)가 함께 쓴다.
 * 지우는 것: 계정 파일, 서버 메모리의 사용자 정보, 요청 기록의 사용자 표시.
 */

type OpsForgetter = { mark: (key: StoreKey) => Promise<void>; erase: () => Promise<void> };
let ops: OpsForgetter | null = null;

/** 요청 기록을 켠 서버(src/server/main.ts)가 사용자 표시를 지우는 방법을 등록한다. */
export function setOpsForgetter(f: OpsForgetter | null) {
  ops = f;
}

function forgetMemory(key: StoreKey) {
  forgetPlaylistUser(key);
  forgetSearchUser(key);
  forgetRate(key);
  forgetAppCodes(key);
}

/** cond 를 주면 지우기 직전에 다시 확인한다. 지웠으면 true. */
export async function deleteAccount(key: StoreKey, cond?: (d: StoreData) => boolean): Promise<boolean> {
  if (cond) {
    if (!(await deleteStoreIf(key, cond))) return false;
  } else await deleteStore(key);
  forgetMemory(key);
  // 기록을 지우다 실패해도 계정 파일은 이미 지웠다. 지울 표시는 디스크에 남아 다음 정리(6시간마다) 때 다시 지운다.
  try {
    await ops?.mark(key);
    void ops?.erase().catch((e) => console.error("[account] 요청 기록 표시 지우기:", (e as Error).message));
  } catch (e) {
    console.error("[account] 요청 기록 표시 지우기:", (e as Error).message);
  }
  return true;
}

/** 한 시간마다: 기한이 지난 메모리 항목과, 삭제와 겹친 요청이 뒤늦게 넣은 지운 계정의 항목을 치운다. */
export async function sweepMemory() {
  prunePlaylistMemory();
  pruneRates();
  forgetAppCodes();
  for (const key of new Set([...playlistUsers(), ...searchUsers()])) {
    if (key !== MOCK_KEY && !(await storeExists(key))) forgetMemory(key);
  }
}
