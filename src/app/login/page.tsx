"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";

function LoginInner() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const [email, setEmail] = useState("");
  const [showEmail, setShowEmail] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(params.get("error") ? "로그인에 실패했습니다. 다시 시도해 주세요." : null);
  const [busy, setBusy] = useState(false);
  // Supabase에 Google provider가 켜져 있는지 (꺼져 있으면 버튼이 Supabase 오류 페이지로 넘어간다)
  const [googleOn, setGoogleOn] = useState<boolean | null>(null);
  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! } })
      .then((r) => r.json())
      .then((j) => {
        setGoogleOn(!!j?.external?.google);
        if (!j?.external?.google) setShowEmail(true);
      })
      .catch(() => setGoogleOn(true));
  }, []);
  const redirectTo = () => `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  const google = async () => {
    setBusy(true);
    setErr(null);
    const { error } = await supabaseBrowser().auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
    if (error) {
      setErr(error.message.includes("provider is not enabled") ? "Google 로그인이 아직 설정되지 않았습니다." : error.message);
      setBusy(false);
    }
  };

  const sendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const { error } = await supabaseBrowser().auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } });
    setBusy(false);
    if (error) setErr(error.message);
    else setSent(true);
  };

  return (
    <div className="card stack" style={{ maxWidth: 380, margin: "40px auto", textAlign: "center" }}>
      <div style={{ fontSize: "2.4rem" }}>🧠</div>
      <h1 style={{ margin: 0 }}>메모리 시작하기</h1>
      <p className="muted" style={{ margin: 0 }}>내 세트와 기록을 저장하려면 로그인하세요.</p>
      {googleOn === false && <p className="muted" style={{ margin: 0, fontSize: ".85rem" }}>Google 로그인은 준비 중이에요. 이메일로 로그인해 주세요.</p>}
      <button className="btn google" onClick={google} disabled={busy || googleOn !== true}>
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        Google로 계속하기
      </button>

      {!showEmail ? (
        <button className="btn ghost small" style={{ alignSelf: "center" }} onClick={() => setShowEmail(true)}>이메일로 로그인</button>
      ) : sent ? (
        <p style={{ margin: 0 }}>
          <b>{email}</b> 로 로그인 링크를 보냈어요.
          <br />
          메일함에서 링크를 누르면 바로 들어와집니다.
        </p>
      ) : (
        <form className="stack" onSubmit={sendLink}>
          <input className="input" type="email" required placeholder="이메일" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          <button className="btn" disabled={busy}>{busy ? "보내는 중…" : "로그인 링크 받기"}</button>
        </form>
      )}
      {err && <p className="error" style={{ margin: 0 }}>{err}</p>}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginInner />
    </Suspense>
  );
}
