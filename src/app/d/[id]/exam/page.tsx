"use client";

import { useEffect, useRef, useState } from "react";
import { useDeck } from "@/components/DeckProvider";
import { api, choiceSize, fmtTime, josa, sizeClass } from "@/lib/client";
import { makeQuiz, type DirectionMode, type Question } from "@/lib/quiz";
import type { ResultRecord } from "@/lib/types";

type Phase = "setup" | "running" | "done";

export default function Exam() {
  const { deck, record, loggedIn } = useDeck();
  const [phase, setPhase] = useState<Phase>("setup");
  const [count, setCount] = useState(Math.min(20, deck.cards.length));
  const [minutes, setMinutes] = useState(10);
  const [mode, setMode] = useState<DirectionMode>("mixed");
  const [qs, setQs] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [cur, setCur] = useState(0);
  const [startAt, setStartAt] = useState(0);
  const [endAt, setEndAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [spent, setSpent] = useState(0);
  const [history, setHistory] = useState<ResultRecord[]>([]);
  const submitted = useRef(false);

  useEffect(() => {
    if (loggedIn && phase !== "running") {
      api<{ results: ResultRecord[] }>(`/api/decks/${deck.id}/results?kind=exam`).then((r) => setHistory(r.results)).catch(() => {});
    }
  }, [loggedIn, deck.id, phase]);

  const begin = () => {
    setQs(makeQuiz(deck.cards, deck.cards, count, mode));
    setAnswers({}); setCur(0);
    const t = Date.now();
    setStartAt(t); setEndAt(t + minutes * 60_000); setNow(t);
    submitted.current = false;
    setPhase("running");
  };

  const submit = () => {
    if (submitted.current) return;
    submitted.current = true;
    const secs = Math.round((Date.now() - startAt) / 1000);
    setSpent(secs);
    const events = qs.map((q, k) => ({ cardId: q.card.id, type: "answer" as const, correct: answers[k] === q.answerId }));
    record(events);
    const correct = events.filter((e) => e.correct).length;
    if (loggedIn) {
      api(`/api/decks/${deck.id}/results`, {
        method: "POST",
        body: JSON.stringify({ kind: "exam", score: Math.round((correct / qs.length) * 100), total: qs.length, correct, seconds: secs, moves: 0 }),
      }).catch(() => {});
    }
    setPhase("done");
  };

  useEffect(() => {
    if (phase !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => {
    if (phase === "running" && now >= endAt) submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, endAt, phase]);

  if (deck.cards.length < 2) return <div className="card center">시험을 보려면 카드가 2장 이상 필요해요.</div>;

  if (phase === "setup") {
    const counts = [...new Set([10, 20, 30, 50, deck.cards.length].filter((n) => n <= deck.cards.length))].sort((a, b) => a - b);
    return (
      <div className="stack">
        <div className="card stack">
          <b>모의시험</b>
          <div className="grid-2">
            <label className="field">문항 수
              <select className="input" value={count} onChange={(e) => setCount(Number(e.target.value))}>
                {counts.map((n) => <option key={n} value={n}>{n}문항{n === deck.cards.length ? " (전체)" : ""}</option>)}
              </select>
            </label>
            <label className="field">제한 시간
              <select className="input" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                {[3, 5, 10, 15, 30].map((n) => <option key={n} value={n}>{n}분</option>)}
              </select>
            </label>
          </div>
          <label className="field">문제 방향
            <select className="input" value={mode} onChange={(e) => setMode(e.target.value as DirectionMode)}>
              <option value="mixed">섞어서</option>
              <option value="front-to-back">{deck.frontLabel} → {deck.backLabel}</option>
              <option value="back-to-front">{deck.backLabel} → {deck.frontLabel}</option>
            </select>
          </label>
          <button className="btn primary" onClick={begin}>시험 시작</button>
        </div>
        {history.length > 0 && (
          <div className="card">
            <b>지난 성적</b>
            <div className="row" style={{ alignItems: "flex-end", height: 110, gap: 4, marginTop: 10 }}>
              {history.slice(-20).map((r, k) => (
                <div key={k} title={`${new Date(r.createdAt).toLocaleString()} ${r.score}점`} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%", gap: 2 }}>
                  <span className="muted" style={{ fontSize: ".7rem" }}>{r.score}</span>
                  <div style={{ width: "100%", maxWidth: 26, height: `${r.score}%`, minHeight: 2, background: r.score >= 80 ? "var(--ok)" : "var(--accent)", borderRadius: "4px 4px 0 0" }} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (phase === "done") {
    const correct = qs.filter((q, k) => answers[k] === q.answerId).length;
    const score = Math.round((correct / qs.length) * 100);
    return (
      <div className="stack">
        <div className="card center">
          <div className="stat-label">성적표</div>
          <div className="stat-num" style={{ fontSize: "3.2rem", color: score >= 80 ? "var(--ok)" : "var(--bad)" }}>{score}점</div>
          <div className="muted">{correct} / {qs.length} 정답 · {fmtTime(spent)}</div>
        </div>
        <div className="card">
          <table className="table">
            <tbody>
              {qs.map((q, k) => {
                const ok = answers[k] === q.answerId;
                const mine = q.choices.find((c) => c.id === answers[k]);
                return (
                  <tr key={k}>
                    <td className="muted">{k + 1}</td>
                    <td><b>{q.card.front}</b><div className="muted" style={{ fontSize: ".85rem" }}>{q.card.back}</div></td>
                    <td>{ok ? <span className="pill ok">정답</span> : <span className="pill bad">{mine ? `오답: ${mine.label.slice(0, 20)}` : "안 풂"}</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <button className="btn primary" onClick={() => setPhase("setup")}>다시 보기</button>
      </div>
    );
  }

  const q = qs[cur];
  const left = Math.max(0, Math.ceil((endAt - now) / 1000));
  const answered = Object.keys(answers).length;
  return (
    <div className="stack">
      <div className="row">
        <b>{cur + 1} / {qs.length}</b>
        <span className="muted" style={{ fontSize: ".85rem" }}>답 {answered}개</span>
        <div className="spacer" />
        <span className={`pill ${left < 60 ? "bad" : "accent"}`} style={{ fontSize: "1rem" }}>⏱ {fmtTime(left)}</span>
      </div>
      <div className="card q-prompt">
        <div className="muted" style={{ marginBottom: 8 }}>알맞은 {josa(q.direction === "front-to-back" ? deck.backLabel : deck.frontLabel, "을를")} 고르세요</div>
        <div className={`card-text ${sizeClass(q.prompt)}`} style={{ fontWeight: 700 }}>{q.prompt}</div>
      </div>
      <div className="choices">
        {q.choices.map((c) => (
          <button key={c.id} className={`choice ${choiceSize(q.choices.map((x) => x.label))} ${answers[cur] === c.id ? "picked" : ""}`}
            onClick={() => {
              setAnswers((a) => ({ ...a, [cur]: c.id }));
              if (cur < qs.length - 1) setTimeout(() => setCur((x) => Math.min(x + 1, qs.length - 1)), 150);
            }}>{c.label}</button>
        ))}
      </div>
      <div className="row">
        <button className="btn" onClick={() => setCur(Math.max(0, cur - 1))} disabled={cur === 0}>← 이전</button>
        <div className="spacer" />
        <button className="btn" onClick={() => setCur(Math.min(qs.length - 1, cur + 1))} disabled={cur === qs.length - 1}>다음 →</button>
      </div>
      <div className="row wrap" style={{ gap: 4 }}>
        {qs.map((_, k) => (
          <button key={k} className="btn small" onClick={() => setCur(k)}
            style={{ minWidth: 36, padding: 0, background: k === cur ? "var(--accent)" : answers[k] ? "var(--accent-soft)" : undefined, color: k === cur ? "#fff" : undefined }}>{k + 1}</button>
        ))}
      </div>
      <button className="btn primary" onClick={() => {
        const rest = qs.length - answered;
        if (rest === 0 || confirm(`아직 ${rest}문항을 안 풀었어요. 제출할까요?`)) submit();
      }}>제출</button>
    </div>
  );
}
