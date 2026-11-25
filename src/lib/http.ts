import { NotLoggedInError } from "./google";

export function errorResponse(e: unknown): Response {
  if (e instanceof NotLoggedInError) {
    return Response.json({ error: "not_logged_in", message: e.message }, { status: 401 });
  }
  console.error(e);
  return Response.json({ error: "server_error", message: (e as Error).message }, { status: 500 });
}
