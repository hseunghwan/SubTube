"use client";

import { hasKey, t } from "./i18n";
import type { AuthStatus, Settings } from "./types";

export type StatusResponse = AuthStatus & { settings: Settings };

export async function getJson<T>(url: string): Promise<{ ok: true; data: T } | { ok: false; status: number; message: string }> {
  const res = await fetch(url, { cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, status: res.status, message: apiMessage(body, res.status) };
  return { ok: true, data: body as T };
}

export async function putJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** API 오류 응답({ error, message })을 화면 언어로. 아는 오류 코드면 사전 문구, 모르면 서버 문구를 그대로 쓴다. */
export function apiMessage(body: { error?: unknown; message?: unknown; max?: unknown }, status: number): string {
  const key = `apiError.${body.error}`;
  if (typeof body.error === "string" && hasKey(key)) return t(key, { max: String(body.max ?? "") });
  return typeof body.message === "string" ? body.message : `HTTP ${status}`;
}
