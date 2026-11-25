import Watch from "@/components/Watch";

export const metadata = { title: "재생 · subfeed" };

export default async function WatchPage({ searchParams }: PageProps<"/watch">) {
  const v = (await searchParams).v;
  const id = typeof v === "string" && /^[\w-]{6,20}$/.test(v) ? v : null;
  return <Watch key={id ?? ""} id={id} />;
}
