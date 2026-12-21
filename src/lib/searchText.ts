// 검색용 문자열 정규화. 색인에 넣는 글과 검색어에 같은 규칙을 쓴다. node 내장 기능만 쓴다(`node --test` 로 바로 시험).
//   - NFC 로 맞춘다(macOS 등에서 온 풀어 쓴 한글 NFD 도 같은 글자로 본다).
//   - 대소문자를 무시한다.
//   - 띄어쓰기를 무시한다: 색인 글에서 공백을 모두 지우므로 "핵심개념"으로 "핵심 개념"을 찾는다.
// 검색어는 공백으로 낱말을 나누고, 낱말이 모두 들어 있으면 맞은 것으로 본다(어순 무시).

/** 검색어 길이 상한(최근 검색어 저장과 같다). */
export const MAX_QUERY_LENGTH = 100;
/** 낱말 수 상한. 넘는 낱말은 버린다. */
export const MAX_TERMS = 8;

const SPACE = /[\s\u200b\u200c\u200d\u2060\ufeff]+/gu;

/** 색인에 넣는 글: NFC, 소문자, 공백 제거. */
export function compact(s: string): string {
  return s.normalize("NFC").toLowerCase().replace(SPACE, "");
}

/** 검색어를 낱말로 나눈다. 같은 낱말과, 다른 낱말 안에 들어 있는 낱말은 한 번만 센다. */
export function queryTerms(q: string): string[] {
  const words = q
    .slice(0, MAX_QUERY_LENGTH)
    .normalize("NFC")
    .toLowerCase()
    .split(SPACE)
    .filter(Boolean);
  const unique = [...new Set(words)];
  // "ai ai리서치" 처럼 한 낱말이 다른 낱말에 들어 있으면 긴 쪽만 남겨도 결과가 같다.
  return unique.filter((w, i) => !unique.some((o, j) => j !== i && o.length > w.length && o.includes(w))).slice(0, MAX_TERMS);
}

/** 정규화한 글(compact 결과)에 낱말이 모두 들어 있는가. */
export function containsAll(text: string, terms: string[]): boolean {
  return terms.every((t) => text.includes(t));
}
