"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useDeck } from "@/components/DeckProvider";
import { choiceSize, josa, sizeClass } from "@/lib/client";
import SpeakButton from "@/components/SpeakButton";
import { makeQuiz, type DirectionMode, type Question } from "@/lib/quiz";

function QuizInner() {
  const { deck, progress, record } = useDeck();
  const wrongOnly = useSearchParams().get("wrong") === "1";
  const [mode, setMode] = useState<DirectionMode>("mixed");
  const [qs, setQs] = useState<Question[]>([]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [results, setResults] = useState<boolean[]>([]);
  const [combo, setCombo] = useState(0);
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const build = useCallback(() => {
    const targets = wrongOnly ? deck.cards.filter((c) => progressRef.current.get(c.id)?.lastCorrect === false) : deck.cards;
    setQs(makeQuiz(targets, deck.cards, wrongOnly ? targets.length : 10, mode));
    setI(0); setPicked(null); setResults([]); setCombo(0);
  }, [deck.cards, wrongOnly, mode]);

  useEffect(() => { build(); }, [build]);

  if (deck.cards.length < 2) return <div className="card center">퀴즈를 하려면 카드가 2장 이상 필요해요.</div>;
  if (!qs.length) return <div className="card center">{wrongOnly ? "틀린 카드가 없어요. 👏" : "문제를 만드는 중…"}</div>;

  const finished = results.length === qs.length && picked === null;
  if (finished) {
    const correct = results.filter(Boolean).length;
    const wrongQs = qs.filter((_, k) => !results[k]);
    return (
      <div className="stack">
        <div className="card center">
          <div className="stat-label">{wrongOnly ? "오답 다시 풀기" : "퀴즈"} 결과</div>
          <div className="stat-num" style={{ fontSize: "3rem" }}>{correct} / {qs.length}</div>
          <div className="muted">정답률 {Math.round((correct / qs.length) * 100)}%</div>
        </div>
        {wrongQs.length > 0 && (
          <div className="card stack">
            <b>틀린 카드</b>
            {wrongQs.map((q) => <div key={q.card.id}><b>{q.card.front}</b> <span className="muted">— {q.card.back}</span></div>)}
          </div>
        )}
        <div className="grid-2">
          <button className="btn primary" onClick={build}>다시 풀기</button>
          <Link href={`/d/${deck.id}`} className="btn">세트로</Link>
        </div>
      </div>
    );
  }

  const q = qs[i];
  const answered = picked !== null;
  const choose = (id: string) => {
    if (answered) return;
    const ok = id === q.answerId;
    setPicked(id);
    setResults((r) => [...r, ok]);
    setCombo((c) => (ok ? c + 1 : 0));
    record([{ cardId: q.card.id, type: "answer", correct: ok }]);
  };
  const next = () => { setPicked(null); if (i < qs.length - 1) setI(i + 1); };
  const askLabel = q.direction === "front-to-back" ? deck.backLabel : deck.frontLabel;

  return (
    <div className="stack">
      <div className="row muted" style={{ fontSize: ".85rem" }}>
        <span>{i + 1} / {qs.length}</span>
        <div className="spacer" />
        {combo >= 2 && <span className="pill accent">🔥 {combo}연속</span>}
        {!wrongOnly && (
          <select className="input" style={{ width: "auto", minHeight: 30, padding: "2px 6px" }} value={mode} onChange={(e) => setMode(e.target.value as DirectionMode)}>
            <option value="mixed">섞어서</option>
            <option value="front-to-back">{deck.frontLabel} → {deck.backLabel}</option>
            <option value="back-to-front">{deck.backLabel} → {deck.frontLabel}</option>
          </select>
        )}
      </div>
      <div className="progress"><div style={{ width: `${(results.length / qs.length) * 100}%` }} /></div>
      <div className="card q-prompt">
        <div className="muted" style={{ marginBottom: 8 }}>알맞은 {josa(askLabel, "을를")} 고르세요</div>
        <div className={`card-text ${sizeClass(q.prompt)}`} style={{ fontWeight: 700 }}>{q.prompt}</div>
        <div style={{ marginTop: 10 }}>
          <SpeakButton text={q.prompt} lang={q.direction === "front-to-back" ? deck.frontLang : deck.backLang} />
        </div>
      </div>
      <div className="choices">
        {q.choices.map((c) => {
          let cls = `choice ${choiceSize(q.choices.map((x) => x.label))}`;
          if (answered && c.id === q.answerId) cls += " correct";
          else if (answered && c.id === picked) cls += " wrong";
          return <button key={c.id} className={cls} onClick={() => choose(c.id)}>{c.label}</button>;
        })}
      </div>
      {answered && (
        <div className="card row" style={{ background: picked === q.answerId ? "var(--ok-soft)" : "var(--bad-soft)" }}>
          <div style={{ flex: 1 }}>
            <b>{picked === q.answerId ? "정답!" : "아쉬워요"}</b>
            <div className="row wrap" style={{ gap: 6 }}>
              {q.card.front} <SpeakButton text={q.card.front} lang={deck.frontLang} /> — {q.card.back} <SpeakButton text={q.card.back} lang={deck.backLang} />
            </div>
            {q.card.note && <div className="muted" style={{ fontSize: ".85rem" }}>{q.card.note}</div>}
          </div>
          <button className="btn primary" onClick={next} autoFocus>{i < qs.length - 1 ? "다음" : "결과 보기"}</button>
        </div>
      )}
    </div>
  );
}

export default function QuizPage() {
  return <Suspense><QuizInner /></Suspense>;
}
