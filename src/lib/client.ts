"use client";

import type { AuthStatus, Settings } from "./types";

export type StatusResponse = AuthStatus & { settings: Settings };

export async function getJson<T>(url: string): Promise<{ ok: true; data: T } | { ok: false; status: number; message: string }> {
  const res = await fetch(url, { cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, status: res.status, message: body.message ?? `HTTP ${res.status}` };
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
