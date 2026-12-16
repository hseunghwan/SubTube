"use client";

import { useSyncExternalStore } from "react";
import { useData } from "./DataProvider";
import Feed from "./Feed";
import Landing from "./Landing";

const noop = () => () => {};
/** 서버(src/server)가 쿠키를 보고 붙인 표시. "1" 로그인, "0" 아님, "?" 표시 없음(next dev 처럼 서버를 거치지 않은 경우). */
const sessionMark = () => document.documentElement.dataset.session ?? "?";
const authErrorParam = () => new URLSearchParams(location.search).get("auth_error") ?? "";

export default function HomeGate() {
  const mark = useSyncExternalStore(noop, sessionMark, () => "0");
  const authError = useSyncExternalStore(noop, authErrorParam, () => "");
  const { status } = useData();
  const loggedIn = mark === "1" || (mark === "?" && (status?.mode === "mock" || status?.loggedIn === true));
  return loggedIn ? <Feed /> : <Landing authError={authError || undefined} />;
}
