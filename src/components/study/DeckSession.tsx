"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useDeck } from "@/components/DeckProvider";
import { hardToType } from "@/lib/grade";
import { resolveLang, speechSupported } from "@/lib/speech";
import StudySession, { type ModePolicy, type SessionCard, type SessionResult } from "./StudySession";

/** 세트 하나로 쓰기·듣기 연습 (틀린 건 맞힐 때까지 다시) */
export default function DeckSession({ policy, title, intro }: { policy: ModePolicy; title: string; intro: string }) {
  const { deck, progress, record } = useDeck();
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<"ready" | "study" | "done">("ready");
  const [onlyUnknown, setOnlyUnknown] = useState(false);
  const [result, setResult] = useState<SessionResult | null>(null);

  const all: SessionCard[] = useMemo(
    () => deck.cards.map((c) => ({
      ...c, deckId: deck.id, frontLabel: deck.frontLabel, backLabel: deck.backLabel,
      frontLang: deck.frontLang, backLang: deck.backLang, box: 0,
    })),
    [deck],
  );
  const pools = useMemo(() => ({ [deck.id]: deck.cards.map((c) => ({ id: c.id, front: c.front, back: c.back })) }), [deck]);
  const listenable = all.filter((c) => !hardToType(c.front) && resolveLang(c.frontLang, c.front));
  const base = policy === "listen" ? listenable : all;
  const unknown = base.filter((c) => !progress.get(c.id)?.known);
  const cards = onlyUnknown ? unknown : base;

  if (policy === "listen" && (!listenable.length || (typeof window !== "undefined" && !speechSupported()))) {
    return <div className="card center">이 세트는 듣기로 할 카드가 없어요.<br /><span className="muted" style={{ fontSize: ".85rem" }}>세트 편집에서 앞면 읽는 언어를 정하거나, 소리가 나는 브라우저에서 해 주세요.</span></div>;
  }

  if (phase === "study") {
    return (
      <StudySession key={round} cards={cards} pools={pools} policy={policy}
        onRecord={(c, ok) => record([{ cardId: c.id, type: "answer", correct: ok }])}
        onFinish={(r) => { setResult(r); setPhase("done"); }} />
    );
  }
  if (phase === "done" && result) {
    return (
      <div className="card center">
        <div style={{ fontSize: "2.4rem" }}>🎉</div>
        <div className="stat-num">{result.firstTryCorrect} / {result.total}</div>
        <div className="muted">처음에 맞힌 카드 · 다시 푼 횟수 {result.retries}</div>
        <div className="row" style={{ justifyContent: "center", marginTop: 14 }}>
          <button className="btn primary" onClick={() => { setRound((r) => r + 1); setPhase("study"); }}>한 번 더</button>
          <Link href="/today" className="btn">🧠 오늘의 학습</Link>
        </div>
      </div>
    );
  }
  return (
    <div className="card stack" style={{ textAlign: "center" }}>
      <b style={{ fontSize: "1.15rem" }}>{title}</b>
      <p className="muted" style={{ margin: 0 }}>{intro}</p>
      <label className="row" style={{ justifyContent: "center", fontSize: ".9rem" }}>
        <input type="checkbox" checked={onlyUnknown} onChange={(e) => setOnlyUnknown(e.target.checked)} />아직 못 외운 것만 ({unknown.length}장)
      </label>
      <button className="btn primary" disabled={!cards.length} onClick={() => { setRound((r) => r + 1); setPhase("study"); }}>시작 ({cards.length}장)</button>
    </div>
  );
}
