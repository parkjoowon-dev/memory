"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useDeck } from "./DeckProvider";

export default function DeckTabs() {
  const { deck, saveError, loggedIn } = useDeck();
  const path = usePathname();
  const base = `/d/${deck.id}`;
  const tabs = [
    { href: base, label: "세트" },
    { href: `${base}/swipe`, label: "↕️ 넘기기" },
    { href: `${base}/write`, label: "✍️ 쓰기" },
    { href: `${base}/listen`, label: "🎧 듣기" },
    { href: `${base}/quiz`, label: "❓ 퀴즈" },
    { href: `${base}/exam`, label: "📝 시험" },
  ];
  return (
    <>
      <div className="tabs">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} className={`btn small ${path === t.href ? "primary" : ""}`}>{t.label}</Link>
        ))}
      </div>
      {saveError && <p className="error" style={{ fontSize: ".85rem" }}>기록 저장 실패: {saveError}</p>}
      {!loggedIn && path !== base && (
        <p className="muted" style={{ fontSize: ".8rem", marginTop: -6 }}>
          <Link href={`/login?next=${encodeURIComponent(path)}`} style={{ color: "var(--accent)" }}>로그인</Link>하면 기록이 저장돼요.
        </p>
      )}
    </>
  );
}
