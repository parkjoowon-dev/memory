"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import StudySession, { type SessionCard, type SessionResult } from "@/components/study/StudySession";
import { api } from "@/lib/client";
import type { Category, TodayResponse } from "@/lib/types";

const NEW_KEY = "memory.newPerDay";
const NEW_OPTIONS = [0, 5, 10, 20, 30];

export default function TodayClient() {
  const c = useSearchParams().get("c");
  const [newPerDay, setNewPerDay] = useState(10);
  const [data, setData] = useState<TodayResponse | null>(null);
  const [folder, setFolder] = useState<string | null>(null);
  const [phase, setPhase] = useState<"ready" | "study" | "done">("ready");
  const [result, setResult] = useState<SessionResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    const raw = localStorage.getItem(NEW_KEY);
    const v = raw == null ? NaN : Number(raw); // 저장한 적 없으면 기본 10 그대로 (Number(null) = 0 이 되지 않게)
    if (NEW_OPTIONS.includes(v)) setNewPerDay(v);
  }, []);

  const load = useCallback(async (n: number) => {
    setErr(null);
    try {
      const r = await api<TodayResponse>(`/api/review/today?new=${n}${c ? `&c=${c}` : ""}`);
      setData(r);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "불러오기 실패");
    }
  }, [c]);

  useEffect(() => { load(newPerDay); }, [load, newPerDay]);
  useEffect(() => {
    if (!c) return setFolder(null);
    api<{ categories: Category[] }>("/api/categories").then((r) => {
      const byId = new Map(r.categories.map((x) => [x.id, x]));
      const names: string[] = [];
      for (let id: string | null = c, i = 0; id && i < 20; i++) { const x = byId.get(id); if (!x) break; names.unshift(x.name); id = x.parentId; }
      setFolder(names.join(" › ") || null);
    }).catch(() => {});
  }, [c]);

  const record = (card: SessionCard, correct: boolean) => {
    // keepalive: 마지막 카드 직후 탭을 닫거나 새로고침해도 기록 요청이 끝까지 간다
    api("/api/review", { method: "POST", keepalive: true, body: JSON.stringify({ events: [{ cardId: card.id, correct }] }) })
      .then(() => setSaveErr(null))
      .catch((e) => setSaveErr(e.message));
  };

  if (err) return <div className="card center"><p className="error">{err}</p><button className="btn" onClick={() => load(newPerDay)}>다시 시도</button></div>;
  if (!data) return <div className="center muted">오늘 할 카드를 모으는 중…</div>;

  const s = data.stats;
  const cards: SessionCard[] = data.cards;

  if (phase === "study") {
    return (
      <div className="stack">
        {saveErr && <p className="error" style={{ fontSize: ".85rem" }}>기록 저장 실패: {saveErr}</p>}
        <StudySession
          key={round}
          cards={cards}
          pools={data.pools}
          policy="auto"
          onRecord={record}
          onFinish={(r) => { setResult(r); setPhase("done"); }}
        />
      </div>
    );
  }

  if (phase === "done" && result) {
    const pct = result.total ? Math.round((result.firstTryCorrect / result.total) * 100) : 0;
    return (
      <div className="stack">
        <div className="card center">
          <div style={{ fontSize: "2.6rem" }}>🎉</div>
          <div className="stat-num">오늘 {result.total}장 끝!</div>
          <div className="muted">처음에 맞힘 {result.firstTryCorrect}장 ({pct}%) · 다시 푼 횟수 {result.retries}</div>
          <div className="streak-big">🔥 {Math.max(s.streak, 1)}일 연속</div>
        </div>
        {result.wrongCards.length > 0 && (
          <div className="card stack">
            <b>헷갈렸던 카드 <span className="muted" style={{ fontWeight: 400, fontSize: ".85rem" }}>내일 다시 나와요</span></b>
            {result.wrongCards.map((w) => <div key={w.id}><b>{w.front}</b> <span className="muted">— {w.back}</span></div>)}
          </div>
        )}
        <div className="grid-2">
          <button className="btn primary" onClick={async () => { await load(newPerDay); setRound((r) => r + 1); setPhase("ready"); }}>더 할 게 있는지 보기</button>
          <Link href="/stats" className="btn">📊 기록 보기</Link>
        </div>
        <Link href={c ? `/?c=${c}` : "/"} className="btn ghost">내 세트로</Link>
      </div>
    );
  }

  return (
    <div className="stack">
      <h1 style={{ marginBottom: 0 }}>🧠 오늘의 학습</h1>
      {folder && <div className="muted">📁 {folder} 안의 카드만</div>}
      <div className="card today-card">
        <div className="today-nums">
          <div><div className="stat-num">{s.due}</div><div className="stat-label">복습할 카드</div></div>
          <div><div className="stat-num">{s.newToday}</div><div className="stat-label">새 카드</div></div>
          <div><div className="stat-num">🔥{s.streak}</div><div className="stat-label">연속 학습일</div></div>
        </div>
        {cards.length > 0 ? (
          <button className="btn primary block" onClick={() => { setRound((r) => r + 1); setPhase("study"); }}>
            시작하기 ({cards.length}장)
          </button>
        ) : (
          <p className="center muted" style={{ padding: 8, margin: 0 }}>
            오늘 할 카드를 다 했어요! 👏
            {s.todayReviews > 0 && <><br />오늘 {s.todayReviews}번 복습 · 정답 {s.todayCorrect}번</>}
          </p>
        )}
      </div>
      <div className="card stack" style={{ gap: 8 }}>
        <b>이렇게 공부해요</b>
        <ul className="method-list">
          <li><b>간격 반복</b> — 잊어버릴 즈음에 다시 나와요. 맞히면 1→3→7→14→30일로 간격이 늘고, 틀리면 내일 다시.</li>
          <li><b>인출 연습</b> — 답을 보기 전에 먼저 떠올려요. 새 카드는 보고 떠올리기, 익숙해지면 고르기 → <b>직접 쓰기</b>로 어려워져요.</li>
          <li><b>듣고 쓰기</b> — 발음이 있는 카드는 가끔 소리만 듣고 받아써요.</li>
          <li><b>섞어서</b> — 여러 세트가 섞여 나와 헷갈리는 것도 구분하게 돼요.</li>
          <li><b>틀린 건 바로 다시</b> — 몇 장 뒤에 다시 나와요. 맞힐 때까지.</li>
        </ul>
      </div>
      <label className="row muted" style={{ fontSize: ".9rem" }}>
        하루 새 카드
        <select className="input" style={{ width: "auto", minHeight: 32, padding: "2px 8px" }} value={newPerDay}
          onChange={(e) => { const v = Number(e.target.value); setNewPerDay(v); localStorage.setItem(NEW_KEY, String(v)); }}>
          {NEW_OPTIONS.map((n) => <option key={n} value={n}>{n}장</option>)}
        </select>
        {s.newIntroduced > 0 && <span>(오늘 {s.newIntroduced}장 시작함)</span>}
      </label>
    </div>
  );
}
