import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export function supabaseConfigured() {
  return !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // 서버 컴포넌트에서는 쿠키를 쓸 수 없다. 미들웨어가 세션을 갱신한다.
        }
      },
    },
  });
}

export interface SessionUser {
  id: string;
  email: string | null;
}

/** 로그인 사용자 (Supabase Auth 서버에서 토큰을 검증). 개발용 DEV_USER_ID 는 production 에서 무시. */
export async function getUser(): Promise<SessionUser | null> {
  if (process.env.NODE_ENV !== "production" && process.env.DEV_USER_ID) {
    return { id: process.env.DEV_USER_ID, email: "dev@local" };
  }
  if (!supabaseConfigured()) return null;
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  return data.user ? { id: data.user.id, email: data.user.email ?? null } : null;
}

export function loginRequired() {
  return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
}
