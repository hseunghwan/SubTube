"use client";

/* eslint-disable @next/next/no-img-element -- 썸네일 원본 URL 사용 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { useT } from "@/lib/i18n";
import { addSharedChannel, clearShared, resumeAfterLogin, sharedText } from "@/lib/share";
import { findVideoId } from "@/lib/shareLink";
import { toast } from "@/lib/toast";
import { useData } from "./DataProvider";

const noop = () => () => {};

/** 설치한 PWA 로 공유받은 화면. 이 주소는 아무 링크로나 열 수 있으므로 버튼을 누르기 전에는 아무것도 바꾸지 않는다. */
export default function Share() {
  const { status } = useData();
  const router = useRouter();
  const t = useT();
  const text = useSyncExternalStore(noop, sharedText, () => null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const video = text === null ? null : findVideoId(text);

  async function add() {
    setAdding(true);
    setError("");
    const r = await addSharedChannel(text ?? "");
    setAdding(false);
    if (r.kind !== "done") return setError(r.text);
    clearShared();
    toast(r.text);
    router.replace("/");
  }

  if (text === null) return <main className="empty" />;
  if (!video) {
    return (
      <main className="empty">
        <h2>{t("share.notVideo")}</h2>
        <Link className="pill-btn" href="/">
          {t("picker.viewFeed")}
        </Link>
      </main>
    );
  }
  return (
    <main className="empty share">
      <img src={`https://i.ytimg.com/vi/${video}/mqdefault.jpg`} alt="" width={320} height={180} />
      <h2>{t("share.title")}</h2>
      <p>{t("share.desc")}</p>
      {error && <p role="alert">{error}</p>}
      {status && !status.loggedIn ? (
        <a className="pill-outline" href="/api/auth/login" onClick={resumeAfterLogin}>
          <span className="g-circle">G</span> {t("auth.signIn")}
        </a>
      ) : (
        <button className="pill-btn dark" onClick={add} disabled={adding || !status}>
          {adding ? t("picker.checking") : t("picker.add")}
        </button>
      )}
    </main>
  );
}
