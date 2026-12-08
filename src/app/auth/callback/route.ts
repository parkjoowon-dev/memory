import { NextResponse } from "next/server";
import { publicOrigin } from "@/lib/origin";
import { supabaseServer } from "@/lib/supabase/server";

/** Google·이메일 링크 로그인 뒤 돌아오는 곳 (PKCE code → 세션 쿠키) */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = publicOrigin(request);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next");
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  if (code) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(safeNext, origin));
    console.error("auth callback:", error.message);
  }
  return NextResponse.redirect(new URL("/login?error=1", origin));
}
