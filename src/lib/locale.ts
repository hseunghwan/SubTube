// 지원 언어와 언어 고르기. 순수 함수만 두어 서버(레이아웃의 인라인 스크립트)와 테스트에서도 쓴다.

export const LOCALES = ["ko", "en", "ja", "zh-TW", "zh-CN", "pt-BR", "es-419", "id", "de", "fr", "vi", "th"] as const;
export type Locale = (typeof LOCALES)[number];

/** 정적 HTML 을 미리 그리는 언어. 클라이언트가 첫 렌더(하이드레이션)를 이 언어로 맞춘 뒤 바꾼다. */
export const PRERENDER_LOCALE: Locale = "ko";

/** 언어 선택 메뉴에 보이는 이름(그 언어로 쓴 이름). */
export const LOCALE_NAMES: Record<Locale, string> = {
  ko: "한국어",
  en: "English",
  ja: "日本語",
  "zh-TW": "繁體中文",
  "zh-CN": "简体中文",
  "pt-BR": "Português (Brasil)",
  "es-419": "Español (Latinoamérica)",
  id: "Bahasa Indonesia",
  de: "Deutsch",
  fr: "Français",
  vi: "Tiếng Việt",
  th: "ไทย",
};

/** 법률 문서(개인정보처리방침·약관)는 한국어와 영어만 둔다. 나머지 언어는 영어판을 보여 준다. */
export const legalLocale = (l: Locale): "ko" | "en" => (l === "ko" ? "ko" : "en");

export const LOCALE_STORAGE_KEY = "locale";

/**
 * 저장된 선택 → 기기 언어 순서(navigator.languages)로 고른다. 지원하지 않으면 영어.
 * 번체(Hant)와 zh-TW/HK/MO 는 zh-TW, 간체(Hans)와 나머지 중국어는 zh-CN, 포르투갈어는 pt-BR, 스페인어는 es-419 로 묶는다.
 *
 * 레이아웃이 이 함수 본문을 문자열로 인라인 스크립트에 넣으므로 바깥 이름을 참조하지 말고 브라우저가 그대로 읽는 문법으로만 쓴다.
 */
export function resolveLocale(saved: string | null | undefined, languages: readonly string[]): Locale {
  const list = ["ko", "en", "ja", "zh-TW", "zh-CN", "pt-BR", "es-419", "id", "de", "fr", "vi", "th"];
  if (saved && list.indexOf(saved) >= 0) return saved as Locale;
  for (let i = 0; i < languages.length; i++) {
    const tag = String(languages[i] || "").toLowerCase().replace(/_/g, "-");
    const parts = tag.split("-");
    const lang = parts[0];
    if (lang === "zh") {
      if (parts.indexOf("hant") > 0) return "zh-TW";
      if (parts.indexOf("hans") > 0) return "zh-CN";
      if (parts.indexOf("tw") > 0 || parts.indexOf("hk") > 0 || parts.indexOf("mo") > 0) return "zh-TW";
      return "zh-CN";
    }
    if (lang === "pt") return "pt-BR";
    if (lang === "es") return "es-419";
    if (lang === "in") return "id"; // 옛 Android 가 쓰던 인도네시아어 코드
    if (["ko", "en", "ja", "id", "de", "fr", "vi", "th"].indexOf(lang) >= 0) return lang as Locale;
  }
  return "en";
}
