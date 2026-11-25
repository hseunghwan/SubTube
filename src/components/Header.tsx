"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getJson, type StatusResponse } from "@/lib/client";
import ThemeToggle from "./ThemeToggle";

export default function Header() {
  const pathname = usePathname();
  const [status, setStatus] = useState<StatusResponse | null>(null);

  useEffect(() => {
    getJson<StatusResponse>("/api/status").then((r) => r.ok && setStatus(r.data));
  }, [pathname]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    // 화면 상태를 모두 초기화하려고 전체 새로고침한다.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    location.href = "/";
  }

  return (
    <>
      <header className="header">
        <Link href="/" className="brand">
          <span className="brand-mark" aria-hidden>
            ▤
          </span>
          <span className="brand-text">subfeed</span>
        </Link>
        <nav className="nav">
          <Link href="/" aria-current={pathname === "/" ? "page" : undefined}>
            피드
          </Link>
          <Link href="/channels" aria-current={pathname === "/channels" ? "page" : undefined}>
            채널 선택
          </Link>
        </nav>
        <div className="header-right">
          <ThemeToggle />
          {status?.mode === "live" &&
            (status.loggedIn ? (
              <button className="btn" onClick={logout}>
                로그아웃
              </button>
            ) : (
              <a className="btn btn-primary" href="/api/auth/login">
                Google 로그인
              </a>
            ))}
        </div>
      </header>
      {status?.mode === "mock" && (
        <div className="banner">
          <b>목업 모드</b> — Google OAuth 키가 없어서 가상 채널/영상을 보여줍니다. 실제 구독을 보려면{" "}
          <code>.env.local</code>에 <code>GOOGLE_CLIENT_ID</code>/<code>GOOGLE_CLIENT_SECRET</code>을 넣고 서버를
          재시작하세요. (재생은 공개 샘플 영상으로 대체)
        </div>
      )}
    </>
  );
}
