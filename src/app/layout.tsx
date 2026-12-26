import type { Metadata, Viewport } from "next";
import { Roboto } from "next/font/google";
import Analytics from "@/components/Analytics";
import AppShell from "@/components/AppShell";
import DataProvider from "@/components/DataProvider";
import I18nProvider from "@/components/I18nProvider";
import PlayerProvider from "@/components/MiniPlayer";
import ServiceWorker from "@/components/ServiceWorker";
import ShareReceiver from "@/components/ShareReceiver";
import Toaster from "@/components/Toaster";
import TouchFeedback from "@/components/TouchFeedback";
import { analyticsEnabled, gtagInit, gtagSrc } from "@/lib/analytics";
import { shareScript } from "@/lib/shareLink";
import { themeScript } from "@/lib/theme";
import { LOCALE_STORAGE_KEY, PRERENDER_LOCALE, resolveLocale } from "@/lib/locale";
import ko from "@/messages/ko.json";
import "./globals.css";

const roboto = Roboto({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-roboto" });

export const metadata: Metadata = {
  title: "SubTube",
  description: ko["app.description"],
  applicationName: "SubTube",
  appleWebApp: { capable: true, title: "SubTube", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ff0033",
};


// 언어도 첫 페인트 전에 정해 <html lang> 을 맞춘다. 정적 HTML 은 ko 로 그려져 있으므로 다른 언어면
// React 가 그 언어로 다시 그릴 때까지 본문을 가린다(I18nProvider 가 푼다). JS 가 멈춰도 3초 뒤엔 보인다.
const localeScript = `try{var s=null;try{s=localStorage.getItem(${JSON.stringify(LOCALE_STORAGE_KEY)})}catch(e){}var n=navigator,l=(${resolveLocale.toString()})(s,n.languages&&n.languages.length?n.languages:[n.language]),d=document.documentElement;d.lang=l;if(l!==${JSON.stringify(PRERENDER_LOCALE)}){d.dataset.i18nPending="";setTimeout(function(){delete d.dataset.i18nPending},3000)}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={PRERENDER_LOCALE} className={roboto.variable} suppressHydrationWarning>
      <head>
        {/* 저장된 테마를 첫 페인트 전에 적용해서 깜박임을 막는다(로그인했을 때만). */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: localeScript }} />
        {/* 공유 글을 주소에서 뺀다. 주소를 읽는 gtag 보다 먼저 둔다. */}
        <script dangerouslySetInnerHTML={{ __html: shareScript }} />
        {/* GA4(lib/analytics.ts): 이벤트를 보내는 React 효과보다 먼저 gtag 가 있도록 <head> 에 둔다. */}
        {analyticsEnabled() && (
          <>
            <script async src={gtagSrc()} />
            <script dangerouslySetInnerHTML={{ __html: gtagInit() }} />
          </>
        )}
      </head>
      <body>
        <I18nProvider />
        <DataProvider>
          <PlayerProvider>
            <AppShell>{children}</AppShell>
          </PlayerProvider>
          <ShareReceiver />
        </DataProvider>
        <ServiceWorker />
        <TouchFeedback />
        <Toaster />
        <Analytics />
      </body>
    </html>
  );
}
