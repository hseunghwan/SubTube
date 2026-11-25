import { NotLoggedInError, ScopeError } from "./google";
import { UnauthorizedError } from "./session";

export function errorResponse(e: unknown): Response {
  if (e instanceof NotLoggedInError || e instanceof UnauthorizedError) {
    return Response.json({ error: "not_logged_in", message: e.message }, { status: 401 });
  }
  if (e instanceof ScopeError) {
    return Response.json({ error: "need_scope", message: e.message }, { status: 403 });
  }
  console.error(e);
  return Response.json({ error: "server_error", message: "서버 오류가 발생했습니다" }, { status: 500 });
}

export function forbidden(): Response {
  return Response.json({ error: "forbidden" }, { status: 403 });
}
