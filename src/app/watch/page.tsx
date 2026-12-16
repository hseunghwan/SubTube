import { Suspense } from "react";
import WatchFromQuery from "@/components/WatchFromQuery";

export const metadata = { title: "재생 · SubTube" };

export default function WatchPage() {
  return (
    <Suspense>
      <WatchFromQuery />
    </Suspense>
  );
}
