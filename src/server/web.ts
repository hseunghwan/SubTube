// 라우트가 쓰는 웹 표준(Request/Response) 위의 작은 도우미. 쿠키 문자열은 Next(@edge-runtime/cookies)와 같은 모양으로
// 만든다: 이미 배포된 브라우저와 안드로이드 앱이 받던 Set-Cookie 와 속성·순서가 같아야 하기 때문이다.

export type CookieOptions = {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "lax" | "strict" | "none";
  path?: string;
  /** 초. 0 이 아니면 Expires 도 함께 붙는다(Next 와 같음). */
  maxAge?: number;
};

/** 요청의 Cookie 헤더에서 값 하나(퍼센트 인코딩을 푼 값). 없으면 undefined. */
export function readCookie(req: Request, name: string): string | undefined {
  return cookieValue(req.headers.get("cookie"), name);
}

/** Cookie 헤더 문자열에서 값 하나. Request 를 만들지 않고 읽을 때 쓴다. */
export function cookieValue(header: string | null | undefined, name: string): string | undefined {
  for (const pair of (header ?? "").split(/; */)) {
    const at = pair.indexOf("=");
    if (at <= 0 || pair.slice(0, at) !== name) continue;
    const raw = pair.slice(at + 1);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return undefined;
}

export function serializeCookie(name: string, value: string, o: CookieOptions & { expires?: Date }, now = Date.now()): string {
  const expires = o.maxAge ? new Date(now + o.maxAge * 1000) : o.expires;
  const attrs = [
    `Path=${o.path ?? "/"}`,
    expires && `Expires=${expires.toUTCString()}`,
    typeof o.maxAge === "number" && `Max-Age=${o.maxAge}`,
    o.secure && "Secure",
    o.httpOnly && "HttpOnly",
    o.sameSite && `SameSite=${o.sameSite}`,
  ].filter(Boolean);
  return `${name}=${encodeURIComponent(value)}; ${attrs.join("; ")}`;
}

export function setCookie(res: Response, name: string, value: string, o: CookieOptions) {
  res.headers.append("Set-Cookie", serializeCookie(name, value, o));
}

/** Next 의 cookies().delete() 와 같은 모양: 빈 값, Path=/, Expires=1970. */
export function deleteCookie(res: Response, name: string) {
  res.headers.append("Set-Cookie", serializeCookie(name, "", { expires: new Date(0) }));
}

/** NextResponse.redirect 와 같은 307. Response.redirect 는 헤더를 바꿀 수 없어서 쿠키를 붙일 수 없다. */
export function redirect(url: string | URL, status = 307): Response {
  return new Response(null, { status, headers: { Location: String(url) } });
}
