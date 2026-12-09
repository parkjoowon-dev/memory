"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { BOX_LABEL, INTERVAL_DAYS } from "@/lib/srs";
import type { StatsResponse } from "@/lib/types";

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const dlabel = (d: string) => { const [, m, day] = d.split("-").map(Number); return `${m}/${day}`; };
const wlabel = (d: string) => WEEK[new Date(d + "T00:00:00Z").getUTCDay()];

export default function StatsClient() {
  const [s, setS] = useState<StatsResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api<StatsResponse>("/api/stats").then(setS).catch((e) => setErr(e.message)); }, []);
  if (err) return <p className="error">{err}</p>;
  if (!s) return <div className="center muted">불러오는 중…</div>;

  const maxRev = Math.max(1, ...s.days.map((d) => d.reviews));
  const last7 = s.days.slice(-7);
  const week = last7.reduce((a, d) => ({ r: a.r + d.reviews, c: a.c + d.correct }), { r: 0, c: 0 });
  const maxBox = Math.max(1, ...Object.values(s.boxes));
  const maxUp = Math.max(1, ...s.upcoming.map((u) => u.count));

  return (
    <div className="stack">
      <h1 style={{ marginBottom: 0 }}>📊 학습 기록</h1>
      <div className="grid">
        <div className="card"><div className="stat-num">🔥 {s.streak}일</div><div className="stat-label">연속 학습 (최고 {s.bestStreak}일)</div></div>
        <div className="card"><div className="stat-num">{week.r}</div><div className="stat-label">최근 7일 복습 · 정답률 {week.r ? Math.round((week.c / week.r) * 100) : 0}%</div></div>
        <div className="card"><div className="stat-num">{s.totalReviews}</div><div className="stat-label">전체 복습 수</div></div>
      </div>

      <div className="card">
        <b>날짜별 복습 (30일)</b>
        <div className="bars" aria-label="날짜별 복습 수">
          {s.days.map((d) => (
            <div key={d.day} className="bar-col" title={`${dlabel(d.day)} 복습 ${d.reviews} · 정답 ${d.correct}`}>
              <div className="bar" style={{ height: `${(d.reviews / maxRev) * 100}%` }}>
                <div className="bar-ok" style={{ height: d.reviews ? `${(d.correct / d.reviews) * 100}%` : 0 }} />
              </div>
            </div>
          ))}
        </div>
        <div className="row muted" style={{ fontSize: ".7rem" }}><span>{dlabel(s.days[0].day)}</span><div className="spacer" /><span>오늘</span></div>
        <div className="muted" style={{ fontSize: ".75rem" }}>막대 = 복습 수, 초록 = 맞힌 비율</div>
      </div>

      <div className="card stack" style={{ gap: 8 }}>
        <b>카드 단계 <span className="muted" style={{ fontWeight: 400, fontSize: ".8rem" }}>전체 {s.totalCards}장</span></b>
        {[0, 1, 2, 3, 4, 5].map((b) => (
          <div key={b} className="row" style={{ gap: 8 }}>
            <span style={{ width: 82, fontSize: ".85rem" }}>{BOX_LABEL[b]}</span>
            <div className={`progress ${b >= 3 ? "ok" : ""}`} style={{ flex: 1 }}><div style={{ width: `${(s.boxes[String(b)] / maxBox) * 100}%` }} /></div>
            <span className="muted" style={{ width: 40, textAlign: "right", fontSize: ".85rem" }}>{s.boxes[String(b)]}</span>
          </div>
        ))}
        <div className="muted" style={{ fontSize: ".75rem" }}>
          다음 복습까지: {[1, 2, 3, 4, 5].map((b) => `${b}단계 ${INTERVAL_DAYS[b]}일`).join(" · ")}. 3단계부터 「외움」으로 쳐요.
        </div>
      </div>

      <div className="card">
        <b>앞으로 7일 복습 예정</b>
        <div className="bars small">
          {s.upcoming.map((u, i) => (
            <div key={u.day} className="bar-col">
              <span className="bar-num">{u.count || ""}</span>
              <div className="bar future" style={{ height: `${(u.count / maxUp) * 100}%` }} />
              <span className="bar-day">{i === 0 ? "오늘" : wlabel(u.day)}</span>
            </div>
          ))}
        </div>
      </div>
      <Link href="/today" className="btn primary">🧠 오늘의 학습 하러 가기</Link>
    </div>
  );
}
