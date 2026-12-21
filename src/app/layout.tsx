import type { Metadata, Viewport } from "next";
import { Roboto } from "next/font/google";
import Analytics from "@/components/Analytics";
import AppShell from "@/components/AppShell";
import DataProvider from "@/components/DataProvider";
import PlayerProvider from "@/components/MiniPlayer";
import ServiceWorker from "@/components/ServiceWorker";
import Toaster from "@/components/Toaster";
import TouchFeedback from "@/components/TouchFeedback";
import { analyticsEnabled, gtagInit, gtagSrc } from "@/lib/analytics";
import { themeScript } from "@/lib/theme";
import "./globals.css";

const roboto = Roboto({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-roboto" });

export const metadata: Metadata = {
  title: "SubTube",
  description: "고른 구독 채널만 보는 피드",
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


export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={roboto.variable} suppressHydrationWarning>
      <head>
        {/* 저장된 테마를 첫 페인트 전에 적용해서 깜박임을 막는다(로그인했을 때만). */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {/* GA4(lib/analytics.ts): 이벤트를 보내는 React 효과보다 먼저 gtag 가 있도록 <head> 에 둔다. */}
        {analyticsEnabled() && (
          <>
            <script async src={gtagSrc()} />
            <script dangerouslySetInnerHTML={{ __html: gtagInit() }} />
          </>
        )}
      </head>
      <body>
        <DataProvider>
          <PlayerProvider>
            <AppShell>{children}</AppShell>
          </PlayerProvider>
        </DataProvider>
        <ServiceWorker />
        <TouchFeedback />
        <Toaster />
        <Analytics />
      </body>
    </html>
  );
}
