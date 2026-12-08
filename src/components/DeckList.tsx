import Link from "next/link";
import type { DeckSummary } from "@/lib/types";

export default function DeckList({ decks, showProgress }: { decks: DeckSummary[]; showProgress: boolean }) {
  return (
    <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))" }}>
      {decks.map((d) => {
        const pct = d.cardCount ? Math.round((d.knownCount / d.cardCount) * 100) : 0;
        return (
          <Link key={d.id} href={`/d/${d.id}`} className="card deck-card">
            <div className="title">{d.title}</div>
            <div className="meta">
              {d.frontLabel} → {d.backLabel} · 카드 {d.cardCount}장 {d.isPublic && <span className="pill accent">공개</span>}
            </div>
            {showProgress && (
              <>
                <div className={`progress ${pct === 100 ? "ok" : ""}`}><div style={{ width: `${pct}%` }} /></div>
                <div className="meta">외움 {d.knownCount}/{d.cardCount}</div>
              </>
            )}
          </Link>
        );
      })}
    </div>
  );
}
