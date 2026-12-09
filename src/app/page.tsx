import Link from "next/link";
import { Suspense } from "react";
import DeckList from "@/components/DeckList";
import Library from "@/components/Library";
import TodayBanner from "@/components/TodayBanner";
import { getTodaySummary, listCategories, listMyDecks, listPublicDecks } from "@/lib/repo";
import { getUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getUser();
  const [mine, cats, pub, today] = await Promise.all([
    user ? listMyDecks(user.id) : [],
    user ? listCategories(user.id) : [],
    listPublicDecks(user?.id ?? null),
    user ? getTodaySummary(user.id) : null,
  ]);

  return (
    <>
      {!user && (
        <section className="card hero-box">
          <div style={{ fontSize: "3rem" }}>📝 → ↕️ → 🧠</div>
          <h1>외울 것을 카드로, 게임으로</h1>
          <p className="muted">
            단어·용어·연도… 외울 것을 앞면과 뒷면 카드로 만들고
            <br />
            알면 위로, 모르면 아래로 넘기고 퀴즈·모의시험으로 확인해요.
            <br />
            단어장은 사진을 찍으면 글자를 읽어 넣어 줘요.
          </p>
          <Link href="/login" className="btn primary">시작하기</Link>
        </section>
      )}

      {user && today && <TodayBanner s={today} />}

      {user && (
        <Suspense>
          <Library decks={mine} categories={cats} />
        </Suspense>
      )}

      {pub.length > 0 && (
        <>
          <h2>공개 세트</h2>
          <DeckList decks={pub} showProgress={!!user} />
        </>
      )}
    </>
  );
}
