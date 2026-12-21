"use client";

// 화면 문구 사전과 현재 언어. 정적 export 라 언어는 클라이언트에서 정한다.
// 하이드레이션은 미리 그린 언어(PRERENDER_LOCALE)로 맞추고, I18nProvider 가 첫 페인트 전에 실제 언어로 바꾼다.
import { Fragment, createElement, useSyncExternalStore, type ReactNode } from "react";
import ko from "../messages/ko.json" with { type: "json" };
import { manifestPath } from "./appManifest.ts";
import { LOCALE_STORAGE_KEY, PRERENDER_LOCALE, resolveLocale, type Locale } from "./locale.ts";
import { MESSAGES, type MessageKey } from "./messages.ts";

export type { MessageKey };

let current: Locale = PRERENDER_LOCALE;
const listeners = new Set<() => void>();

export const getLocale = () => current;

function apply(next: Locale) {
  if (next === current) return;
  current = next;
  document.documentElement.lang = next;
  document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.setAttribute("href", manifestPath(next));
  listeners.forEach((l) => l());
}

/** 기기 언어(또는 저장된 선택)로 맞춘다. I18nProvider 가 하이드레이션 직후 한 번 부른다. */
export function applyDetectedLocale() {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(LOCALE_STORAGE_KEY);
  } catch {}
  apply(resolveLocale(saved, navigator.languages?.length ? navigator.languages : [navigator.language]));
}

/** 언어 선택 메뉴에서 고른 언어. null 이면 저장을 지우고 기기 언어를 따른다. */
export function chooseLocale(next: Locale | null) {
  try {
    if (next) localStorage.setItem(LOCALE_STORAGE_KEY, next);
    else localStorage.removeItem(LOCALE_STORAGE_KEY);
  } catch {}
  if (next) apply(next);
  else applyDetectedLocale();
}

export function hasSavedLocale(): boolean {
  try {
    return !!localStorage.getItem(LOCALE_STORAGE_KEY);
  } catch {
    return false;
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

type Vars = Record<string, string | number>;

export const hasKey = (key: string): key is MessageKey => Object.hasOwn(ko, key);

/** 특정 언어의 문구(현재 언어와 무관하게). */
export function tIn(locale: Locale, key: MessageKey): string {
  return MESSAGES[locale][key] ?? ko[key];
}

/** 컴포넌트 밖(토스트, confirm 등)에서 쓰는 번역. 화면에 그리는 곳은 useT() 를 써야 언어가 바뀔 때 다시 그린다. */
export function t(key: MessageKey, vars?: Vars): string {
  const s = tIn(current, key);
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

type CountBase = MessageKey extends infer K ? (K extends `${infer B}.one` ? B : never) : never;
const plurals = new Map<Locale, Intl.PluralRules>();

/** 수에 따라 "{base}.one" / "{base}.other" 중 하나를 고른다. {n} 은 vars.n(없으면 n 을 그 언어로 쓴 수). */
export function tCount(base: CountBase, n: number, vars?: Vars): string {
  let p = plurals.get(current);
  if (!p) plurals.set(current, (p = new Intl.PluralRules(current)));
  const key = (p.select(n) === "one" ? `${base}.one` : `${base}.other`) as MessageKey;
  return t(key, { n: n.toLocaleString(current), ...vars });
}

/** 자리표시자에 React 요소(링크, <code> 등)를 넣는 번역. */
export function tNode(key: MessageKey, vars: Record<string, ReactNode>, locale: Locale = current): ReactNode {
  const s = tIn(locale, key);
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of s.matchAll(/\{(\w+)\}/g)) {
    out.push(s.slice(last, m.index));
    out.push(m[1] in vars ? createElement(Fragment, { key: out.length }, vars[m[1]]) : m[0]);
    last = m.index! + m[0].length;
  }
  out.push(s.slice(last));
  return out;
}

/** 현재 언어를 구독한다. 언어가 바뀌면 이 훅을 부른 컴포넌트가 다시 그려진다. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, getLocale, () => PRERENDER_LOCALE);
}

/** 화면 문구용. 반환한 t 는 렌더 중에만 쓴다. */
export function useT() {
  useLocale();
  return t;
}
