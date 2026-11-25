import { loadStore, updateStore } from "@/lib/store";

export async function POST() {
  const { tokens } = await loadStore(false);
  const token = tokens?.refreshToken ?? tokens?.accessToken;
  if (token) {
    // 구글 쪽 권한도 철회. 실패해도 로컬 토큰은 지운다.
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
      method: "POST",
    }).catch(() => undefined);
  }
  await updateStore(false, (d) => {
    delete d.tokens;
  });
  return Response.json({ ok: true });
}
