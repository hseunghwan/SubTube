"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { onAppShare } from "@/lib/androidApp";
import { t } from "@/lib/i18n";
import { addSharedChannel, CHANNEL_ADDED, takeResume } from "@/lib/share";
import { toast } from "@/lib/toast";
import { useData } from "./DataProvider";

/** 화면에 그리는 것은 없다. 앱이 넘긴 공유를 처리하고, 채널이 추가되면 피드를 다시 받는다. */
export default function ShareReceiver() {
  const { status, reload } = useData();
  const pathname = usePathname();
  const router = useRouter();
  const stale = useRef(false);
  const path = useRef(pathname);

  useEffect(
    () =>
      onAppShare(async (text) => {
        const r = await addSharedChannel(text);
        toast(r.text, r.kind === "login" ? { label: t("auth.signInShort"), href: "/api/auth/login" } : undefined);
        // 로그인 전이면 앱이 공유를 들고 있다가 로그인한 뒤 열리는 페이지에 다시 준다.
        return r.kind !== "login";
      }),
    [],
  );

  // 시청 화면은 피드에 있는 영상 정보로 제목을 그리므로, 보는 동안에는 피드를 비우지 않고 나올 때 다시 받는다.
  useEffect(() => {
    const onAdded = () => {
      if (path.current === "/watch") stale.current = true;
      else reload(false);
    };
    window.addEventListener(CHANNEL_ADDED, onAdded);
    return () => window.removeEventListener(CHANNEL_ADDED, onAdded);
  }, [reload]);
  useEffect(() => {
    path.current = pathname;
    if (!stale.current || pathname === "/watch") return;
    stale.current = false;
    reload(false);
  }, [pathname, reload]);

  // PWA: 공유 화면에서 로그인하러 갔다 왔으면 공유 화면으로 돌아간다.
  const loggedIn = status?.loggedIn ?? false;
  useEffect(() => {
    if (loggedIn && takeResume()) router.replace("/share");
  }, [loggedIn, router]);

  return null;
}
