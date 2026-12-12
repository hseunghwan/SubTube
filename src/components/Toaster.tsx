"use client";

import { useEffect, useState } from "react";
import type { ToastMsg } from "@/lib/toast";

/** YouTube 스낵바: 아래에서 올라오며 나타남(snackbar-slide-in-from-bottom .5s ease), 몇 초 뒤 사라짐. */
export default function Toaster() {
  const [msg, setMsg] = useState<(ToastMsg & { key: number }) | null>(null);
  useEffect(() => {
    let timer = 0;
    const on = (e: Event) => {
      const d = (e as CustomEvent<ToastMsg>).detail;
      setMsg({ ...d, key: Date.now() });
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setMsg(null), d.action ? 8000 : 4000);
    };
    window.addEventListener("subtube-toast", on);
    return () => {
      window.removeEventListener("subtube-toast", on);
      window.clearTimeout(timer);
    };
  }, []);
  if (!msg) return null;
  return (
    <div key={msg.key} className="snackbar" role="status">
      <span>{msg.text}</span>
      {msg.action && (
        <a className="snackbar-action" href={msg.action.href}>
          {msg.action.label}
        </a>
      )}
    </div>
  );
}
