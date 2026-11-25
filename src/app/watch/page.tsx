import Watch from "@/components/Watch";

export const metadata = { title: "재생 · subfeed" };

export default async function WatchPage({ searchParams }: PageProps<"/watch">) {
  const sp = await searchParams;
  const v = sp.v;
  // 피드 미리 재생에서 넘어오면 같은 지점부터 이어 본다.
  const t = typeof sp.t === "string" ? Number.parseInt(sp.t, 10) : NaN;
  const id = typeof v === "string" && /^[\w-]{6,20}$/.test(v) ? v : null;
  return <Watch key={id ?? ""} id={id} start={Number.isFinite(t) && t > 0 ? t : undefined} />;
}
