import Link from "next/link";
import DeckList from "@/components/DeckList";
import { listMyDecks, listPublicDecks } from "@/lib/repo";
import { getUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getUser();
  const [mine, pub] = await Promise.all([user ? listMyDecks(user.id) : [], listPublicDecks(user?.id ?? null)]);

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

      {user && (
        <>
          <div className="row">
            <h1>내 세트</h1>
            <div className="spacer" />
            <Link href="/new" className="btn primary small">+ 새 세트</Link>
          </div>
          {mine.length ? (
            <DeckList decks={mine} showProgress />
          ) : (
            <Link href="/new" className="card hero-box" style={{ display: "block" }}>
              <div style={{ fontSize: "2.4rem" }}>📷</div>
              <b>첫 세트를 만들어 보세요</b>
              <p className="muted" style={{ marginBottom: 0 }}>단어장을 사진으로 찍거나 붙여 넣으면 돼요.</p>
            </Link>
          )}
        </>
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
