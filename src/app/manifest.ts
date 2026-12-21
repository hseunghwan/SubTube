export const dynamic = "force-static";

import type { MetadataRoute } from "next";
import { buildManifest } from "@/lib/appManifest";
import ko from "@/messages/ko.json";

export default function manifest(): MetadataRoute.Manifest {
  return buildManifest("ko", { description: ko["app.description"], channels: ko["mini.channels"] });
}
