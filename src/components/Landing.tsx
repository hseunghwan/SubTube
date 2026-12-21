"use client";

import Link from "next/link";
import { tIn, tNode, useLocale, useT } from "@/lib/i18n";
import type { Locale } from "@/lib/locale";
import { Logo } from "./Icons";

/**
 * 로그인 전 공개 홈페이지: 앱 설명과 정책 링크. OAuth 심사의 '앱 홈페이지' 요건을 겸한다.
 * 화면 언어로 보여 주되, 한국어일 때(미리 그린 정적 HTML 포함)는 심사자를 위해 영어를 함께 둔다.
 */
export default function Landing({ authError }: { authError?: string }) {
  const t = useT();
  const locale = useLocale();
  const withEnglish = locale === "ko";
  return (
    <main className="landing">
      {authError === "not_allowed" && <div className="notice">{t("feed.notAllowed")}</div>}
      <div className="landing-hero">
        <Logo size={104} />
        <h1>SubTube</h1>
        <p className="landing-lead">
          {t("landing.lead")}
          {withEnglish && (
            <>
              <br />
              <span lang="en">{tIn("en", "landing.lead")}</span>
            </>
          )}
        </p>
        <a className="pill-outline" href="/api/auth/login" data-ga-placement="landing">
          <span className="g-circle">G</span> {t("landing.signIn")}
          {withEnglish && ` / ${tIn("en", "landing.signIn")}`}
        </a>
      </div>

      <section className="landing-grid">
        <HowItWorks locale={locale} />
        {withEnglish && <HowItWorks locale="en" />}
        <div>
          <h2>
            {t("landing.dataTitle")}
            {withEnglish && ` / ${tIn("en", "landing.dataTitle")}`}
          </h2>
          <p>{t("landing.data")}</p>
          {withEnglish && <p lang="en">{tIn("en", "landing.data")}</p>}
        </div>
      </section>

      <footer className="landing-footer">
        <Link href="/privacy">
          {t("footer.privacy")}
          {withEnglish && ` · ${tIn("en", "footer.privacy")}`}
        </Link>
        <Link href="/terms">
          {t("footer.terms")}
          {withEnglish && ` · ${tIn("en", "footer.terms")}`}
        </Link>
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">
          {t("landing.youtubeTerms")}
        </a>
        <span>{t("landing.contact", { email: "hyunsh.cycle@gmail.com" })}</span>
      </footer>
    </main>
  );
}

function HowItWorks({ locale }: { locale: Locale }) {
  useT();
  const steps = ["landing.how1", "landing.how2", "landing.how3", "landing.how4"] as const;
  return (
    <div lang={locale}>
      <h2>{tIn(locale, "landing.howTitle")}</h2>
      <ol>
        {steps.map((k) => (
          <li key={k}>{tNode(k, { scope: <code>youtube.force-ssl</code> }, locale)}</li>
        ))}
      </ol>
    </div>
  );
}
