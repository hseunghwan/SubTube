"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n";
import { Logo, Wordmark } from "./Icons";

const STEPS = ["landing.how1", "landing.how2", "landing.how3", "landing.how4"] as const;

/** 로그인 전 공개 홈페이지: 앱 설명과 정책 링크. OAuth 심사의 '앱 홈페이지' 요건을 겸한다. 화면 언어 하나로만 보인다. */
export default function Landing({ authError }: { authError?: string }) {
  const t = useT();
  return (
    <main className="landing">
      {authError === "not_allowed" && <div className="notice">{t("feed.notAllowed")}</div>}
      <div className="landing-hero">
        <Logo size={104} />
        <h1>
          <Wordmark height={40} label={t("brand.name")} />
        </h1>
        <p className="landing-lead">{t("landing.lead")}</p>
        <a className="pill-outline" href="/api/auth/login" data-ga-placement="landing">
          <span className="g-circle">G</span> {t("auth.signIn")}
        </a>
      </div>

      <section className="landing-grid">
        <div>
          <h2>{t("landing.howTitle")}</h2>
          <ol>
            {STEPS.map((k) => (
              <li key={k}>{t(k)}</li>
            ))}
          </ol>
        </div>
        <div>
          <h2>{t("landing.dataTitle")}</h2>
          <p>{t("landing.data")}</p>
        </div>
      </section>

      <footer className="landing-footer">
        <Link href="/privacy">{t("footer.privacy")}</Link>
        <Link href="/terms">{t("footer.terms")}</Link>
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">
          {t("landing.youtubeTerms")}
        </a>
        <span>{t("landing.contact", { email: "hyunsh.cycle@gmail.com" })}</span>
      </footer>
    </main>
  );
}
