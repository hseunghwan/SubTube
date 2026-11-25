import { isMockMode } from "@/lib/config";
import { getSession } from "@/lib/session";
import { MOCK_KEY, loadStore } from "@/lib/store";
import type { AuthStatus, Settings } from "@/lib/types";

const DEFAULT_SETTINGS: Settings = { hideShorts: true, playMode: "embed" };

export async function GET() {
  if (isMockMode()) {
    const store = await loadStore(MOCK_KEY);
    const status: AuthStatus = { mode: "mock", loggedIn: true };
    return Response.json({ ...status, settings: store.settings });
  }
  const session = await getSession();
  if (!session) return Response.json({ mode: "live", loggedIn: false, settings: DEFAULT_SETTINGS });
  const store = await loadStore(session.sub);
  return Response.json({ mode: "live", loggedIn: !!store.tokens, email: session.email, settings: store.settings });
}
