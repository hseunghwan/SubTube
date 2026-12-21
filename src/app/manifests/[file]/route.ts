import { buildManifest } from "@/lib/appManifest";
import { LOCALES, type Locale } from "@/lib/locale";
import { readMessages } from "@/lib/messages";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return LOCALES.map((l) => ({ file: `${l}.webmanifest` }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const lang = (await params).file.replace(/\.webmanifest$/, "") as Locale;
  const m = readMessages(lang);
  return new Response(JSON.stringify(buildManifest(lang, { description: m["app.description"], channels: m["mini.channels"] })), {
    headers: { "Content-Type": "application/manifest+json" },
  });
}
