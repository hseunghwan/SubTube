import { getLocale, t, tCount } from "./i18n.ts";
import type { Locale } from "./locale.ts";

// Intl 객체는 만들 때 비싸서 언어별로 하나씩 둔다.
const rtfs = new Map<Locale, Intl.RelativeTimeFormat>();
const compacts = new Map<Locale, Intl.NumberFormat>();

function rtf(l: Locale) {
  let f = rtfs.get(l);
  if (!f) rtfs.set(l, (f = new Intl.RelativeTimeFormat(l, { numeric: "always" })));
  return f;
}

/** 1.2천, 13만, 1.2K, 1.2万 처럼 짧게 줄인 숫자(YouTube 앱 카드의 조회수 표기) */
export function compactNumber(n: number): string {
  const l = getLocale();
  let f = compacts.get(l);
  if (!f) compacts.set(l, (f = new Intl.NumberFormat(l, { notation: "compact", maximumFractionDigits: 1 })));
  return f.format(n);
}

/** 문장 안에 넣는 줄인 숫자. 한국어는 "조회수 1.2천 회"처럼 수 단위(천·만·억) 뒤를 띄운다. */
export function compactCount(n: number): string {
  const s = compactNumber(n);
  return getLocale() === "ko" && /[가-힣]$/.test(s) ? `${s} ` : s;
}

/** 지난 시각은 "N분 전", 예정 시각은 "N분 후". 단위는 경계에서 내림한다(59분 전 → 1시간 전). */
export function timeAgo(iso: string, now = Date.now()): string {
  const sec = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(sec);
  const f = rtf(getLocale());
  const at = (unitSec: number, unit: Intl.RelativeTimeFormatUnit) => f.format(Math.trunc(sec / unitSec), unit);
  if (abs < 60) return t("format.justNow");
  if (abs < 3600) return at(60, "minute");
  if (abs < 86400) return at(3600, "hour");
  if (abs < 86400 * 7) return at(86400, "day");
  if (abs < 86400 * 30) return at(86400 * 7, "week");
  if (abs < 86400 * 365) return at(86400 * 30, "month");
  return at(86400 * 365, "year");
}

export function formatViews(n?: number): string | null {
  if (n == null) return null;
  return tCount("format.views", n, { n: compactCount(n) });
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(getLocale());
}

export function formatDateTime(iso: string | number): string {
  return new Date(iso).toLocaleString(getLocale());
}

export function formatDuration(sec?: number): string | null {
  if (sec == null || sec === 0) return null;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (x: number) => String(x).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
