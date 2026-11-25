import Feed from "@/components/Feed";
import Landing from "@/components/Landing";
import { isMockMode } from "@/lib/config";
import { getSession } from "@/lib/session";

// 로그인 전에는 서버에서 바로 공개 소개 페이지를 그린다(검색엔진·OAuth 심사자도 JS 없이 볼 수 있게).
export default async function Home({ searchParams }: PageProps<"/">) {
  if (!isMockMode() && !(await getSession())) {
    const err = (await searchParams).auth_error;
    return <Landing authError={typeof err === "string" ? err : undefined} />;
  }
  return <Feed />;
}
