const rtf = new Intl.RelativeTimeFormat("ko", { numeric: "auto" });
const compact = new Intl.NumberFormat("ko", { notation: "compact", maximumFractionDigits: 1 });

export function timeAgo(iso: string, now = Date.now()): string {
  const sec = Math.round((new Date(iso).getTime() - now) / 1000);
  const abs = Math.abs(sec);
  if (abs < 60) return "방금 전";
  if (abs < 3600) return rtf.format(Math.round(sec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(sec / 3600), "hour");
  if (abs < 86400 * 7) return rtf.format(Math.round(sec / 86400), "day");
  if (abs < 86400 * 30) return rtf.format(Math.round(sec / (86400 * 7)), "week");
  if (abs < 86400 * 365) return rtf.format(Math.round(sec / (86400 * 30)), "month");
  return rtf.format(Math.round(sec / (86400 * 365)), "year");
}

/** 1.2천, 13만, 1.2억 처럼 짧게 줄인 숫자(YouTube 앱 카드의 조회수 표기) */
export function compactNumber(n: number): string {
  return compact.format(n);
}

export function formatViews(n?: number): string | null {
  if (n == null) return null;
  return `조회수 ${compactNumber(n)}회`;
}

export function formatDuration(sec?: number): string | null {
  if (sec == null || sec === 0) return null;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (x: number) => String(x).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
