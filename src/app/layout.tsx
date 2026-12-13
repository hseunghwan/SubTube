import type { Metadata, Viewport } from "next";
import { Roboto } from "next/font/google";
import AppShell from "@/components/AppShell";
import DataProvider from "@/components/DataProvider";
import PlayerProvider from "@/components/MiniPlayer";
import ServiceWorker from "@/components/ServiceWorker";
import Toaster from "@/components/Toaster";
import TouchFeedback from "@/components/TouchFeedback";
import "./globals.css";

const roboto = Roboto({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-roboto" });

export const metadata: Metadata = {
  title: "subtube",
  description: "고른 구독 채널만 보는 피드",
  applicationName: "subtube",
  appleWebApp: { capable: true, title: "subtube", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0f0f0f" },
  ],
};

// 저장된 테마를 첫 페인트 전에 적용해서 깜박임을 막는다.
const themeScript = `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={roboto.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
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
      </body>
    </html>
  );
}
