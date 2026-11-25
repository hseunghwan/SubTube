import { isMockMode } from "@/lib/config";
import { loadStore } from "@/lib/store";
import type { AuthStatus } from "@/lib/types";

export async function GET() {
  const mock = isMockMode();
  const store = await loadStore(mock);
  const status: AuthStatus = { mode: mock ? "mock" : "live", loggedIn: mock || !!store.tokens };
  return Response.json({ ...status, settings: store.settings });
}
