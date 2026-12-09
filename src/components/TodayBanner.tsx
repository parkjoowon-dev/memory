import Link from "next/link";

export default function TodayBanner({ s }: { s: { due: number; newToday: number; streak: number; todayReviews: number } }) {
  const total = s.due + s.newToday;
  return (
    <Link href="/today" className="card today-banner">
      <div style={{ flex: 1 }}>
        <div className="today-title">🧠 오늘의 학습</div>
        <div className="today-sub">
          {total > 0 ? <>복습 <b>{s.due}</b>장 · 새 카드 <b>{s.newToday}</b>장</> : s.todayReviews > 0 ? "오늘 할 카드를 다 했어요 👏" : "새로 할 카드가 없어요 — 세트를 만들어 보세요"}
        </div>
      </div>
      <div className="today-streak" title="연속 학습일">🔥{s.streak}</div>
      {total > 0 && <span className="btn small today-go">시작</span>}
    </Link>
  );
}
