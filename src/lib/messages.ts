// node --test 로도 읽히게 상대 경로와 .ts 확장자, JSON import 속성을 쓴다.
// 언어별 화면 문구 사전(src/messages/*.json). ko.json 이 기준이고 다른 언어도 키가 같아야 한다(i18n.test.ts).
import de from "../messages/de.json" with { type: "json" };
import en from "../messages/en.json" with { type: "json" };
import es419 from "../messages/es-419.json" with { type: "json" };
import fr from "../messages/fr.json" with { type: "json" };
import id from "../messages/id.json" with { type: "json" };
import ja from "../messages/ja.json" with { type: "json" };
import ko from "../messages/ko.json" with { type: "json" };
import ptBR from "../messages/pt-BR.json" with { type: "json" };
import th from "../messages/th.json" with { type: "json" };
import vi from "../messages/vi.json" with { type: "json" };
import zhCN from "../messages/zh-CN.json" with { type: "json" };
import zhTW from "../messages/zh-TW.json" with { type: "json" };
import type { Locale } from "./locale.ts";

export type MessageKey = keyof typeof ko;
export type Messages = Record<MessageKey, string>;

export const MESSAGES: Record<Locale, Messages> = {
  ko,
  en,
  ja,
  "zh-TW": zhTW,
  "zh-CN": zhCN,
  "pt-BR": ptBR,
  "es-419": es419,
  id,
  de,
  fr,
  vi,
  th,
};

export const readMessages = (l: Locale): Messages => MESSAGES[l];
