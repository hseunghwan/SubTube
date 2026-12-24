import { NoChannelError, NotLoggedInError, QuotaError, ScopeError } from "./google";
import { RateLimitError, UnauthorizedError } from "./session";
import { AccountGoneError } from "./store";

export function errorResponse(e: unknown): Response {
  if (e instanceof NotLoggedInError || e instanceof UnauthorizedError || e instanceof AccountGoneError) {
    return Response.json({ error: "not_logged_in", message: e.message }, { status: 401 });
  }
  if (e instanceof RateLimitError) {
    return Response.json({ error: "rate_limited", message: e.message }, { status: 429 });
  }
  if (e instanceof ScopeError) {
    return Response.json({ error: "need_scope", message: e.message }, { status: 403 });
  }
  if (e instanceof NoChannelError) {
    return Response.json({ error: "no_channel", message: e.message }, { status: 409 });
  }
  if (e instanceof QuotaError) {
    return Response.json({ error: "quota_exceeded", message: e.message }, { status: 503 });
  }
  console.error(e);
  return Response.json({ error: "server_error", message: "문제가 생겼어요. 잠시 후 다시 시도해 주세요." }, { status: 500 });
}

export function forbidden(): Response {
  return Response.json({ error: "forbidden" }, { status: 403 });
}
