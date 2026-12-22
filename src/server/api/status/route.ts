import { config, isMockMode } from "@/lib/config";
import { fetchMyPicture, hasWriteScope } from "@/lib/google";
import { getSession } from "@/lib/session";
import { MOCK_KEY, loadStore, updateStore, type StoreKey } from "@/lib/store";
import type { AuthStatus, Settings } from "@/lib/types";

const DEFAULT_SETTINGS: Settings = { playMode: "embed" };
const PICTURE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** 아바타는 사용자 파일에 캐시하고 7일마다 새로 받는다. 실패해도 상태 응답은 막지 않는다. */
async function picture(key: StoreKey, cached?: { picture: string; fetchedAt: number }): Promise<string | undefined> {
  if (cached && Date.now() - cached.fetchedAt < PICTURE_TTL_MS) return cached.picture || undefined;
  try {
    const url = await fetchMyPicture(key);
    await updateStore(key, (d) => {
      d.profile = { picture: url, fetchedAt: Date.now() };
    });
    return url || undefined;
  } catch {
    return cached?.picture || undefined;
  }
}

export async function GET(req: Request) {
  if (isMockMode()) {
    const store = await loadStore(MOCK_KEY);
    const status: AuthStatus = { mode: "mock", loggedIn: true };
    return Response.json({ ...status, settings: store.settings });
  }
  const session = await getSession(req);
  if (!session) return Response.json({ mode: "live", loggedIn: false, settings: DEFAULT_SETTINGS });
  const store = await loadStore(session.sub);
  const loggedIn = !!store.tokens && !store.authLostAt;
  return Response.json({
    mode: "live",
    loggedIn,
    email: session.email,
    picture: loggedIn ? await picture(session.sub, store.profile) : undefined,
    // 좋아요·재생목록 저장·고정 댓글에 필요한 권한(youtube.force-ssl)을 승인했는지
    canWrite: loggedIn && hasWriteScope(store.tokens),
    quotaOptions: [...config.quotaOptions],
    settings: store.settings,
  });
}
