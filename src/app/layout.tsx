import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense } from "react";
import NewDeckLink from "@/components/NewDeckLink";
import "./globals.css";
import { getUser } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "메모리 | 카드로 외우는 암기 게임",
  description: "외울 것을 앞면·뒷면 카드로 만들고 넘기기·퀴즈·시험으로 외우는 암기 앱. 단어장 사진의 글자도 읽어 줍니다.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f6f5fb" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  return (
    <html lang="ko">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">🧠 메모리</Link>
          <div className="spacer" />
          {user ? (
            <>
              <Suspense fallback={<Link href="/new" className="btn small primary">+ 새 세트</Link>}>
                <NewDeckLink />
              </Suspense>
              <span className="user" title={user.email ?? ""}>{user.email}</span>
              <form action="/auth/signout" method="post">
                <button className="btn small ghost">로그아웃</button>
              </form>
            </>
          ) : (
            <Link href="/login" className="btn small">로그인</Link>
          )}
        </header>
        <main className="main">{children}</main>
      </body>
    </html>
  );
}
