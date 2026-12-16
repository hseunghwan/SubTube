"use client";

import { useSearchParams } from "next/navigation";
import Watch from "./Watch";

/** /watch?v=<id>&t=<초>. 정적 파일이라 쿼리는 브라우저에서 읽는다. */
export default function WatchFromQuery() {
  const sp = useSearchParams();
  const v = sp.get("v");
  // 피드 미리 재생에서 넘어오면 같은 지점부터 이어 본다.
  const t = Number.parseInt(sp.get("t") ?? "", 10);
  const id = v && /^[\w-]{6,20}$/.test(v) ? v : null;
  return <Watch key={id ?? ""} id={id} start={Number.isFinite(t) && t > 0 ? t : undefined} />;
}
