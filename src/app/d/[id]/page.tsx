"use client";

import Link from "next/link";
import { useState } from "react";
import { useDeck } from "@/components/DeckProvider";

export default function DeckHome() {
  const { deck, progress, record, loggedIn } = useDeck();
  const [copied, setCopied] = useState(false);
  const base = `/d/${deck.id}`;
  const known = deck.cards.filter((c) => progress.get(c.id)?.known).length;
  const wrong = deck.cards.filter((c) => progress.get(c.id)?.lastCorrect === false);
  const pct = deck.cards.length ? Math.round((known / deck.cards.length) * 100) : 0;

  const share = async () => {
    const url = location.href;
    if (navigator.share) await navigator.share({ title: deck.title, url }).catch(() => {});
    else {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <div className="stack">
      {deck.isOwner && (
        <div className="crumb-line">
          <Link href="/">📚 내 세트</Link>
          {deck.categoryPath.map((c) => (
            <span key={c.id}> › <Link href={`/?c=${c.id}`}>{c.name}</Link></span>
          ))}
          <span> · {deck.studyDate.replace(/^(\d{4})-(\d{2})-(\d{2})$/, (_m, _y, mo, d) => `${Number(mo)}월 ${Number(d)}일`)}</span>
        </div>
      )}
      <div className="card stack">
        <div className="row">
          <h1 style={{ margin: 0 }}>{deck.title}</h1>
          <div className="spacer" />
          {deck.isPublic && <span className="pill accent">공개</span>}
        </div>
        {deck.description && <p className="muted" style={{ margin: 0 }}>{deck.description}</p>}
        <div className="muted" style={{ fontSize: ".85rem" }}>
          {deck.frontLabel} → {deck.backLabel} · 카드 {deck.cards.length}장
          {loggedIn && <> · 외움 {known}장</>}
        </div>
        {loggedIn && <div className={`progress ${pct === 100 ? "ok" : ""}`}><div style={{ width: `${pct}%` }} /></div>}
        <div className="row wrap">
          {deck.isOwner && <Link href={`${base}/edit`} className="btn small">✏️ 편집 · 사진 추가</Link>}
          {deck.isPublic && <button className="btn small" onClick={share}>{copied ? "링크 복사됨" : "🔗 공유"}</button>}
        </div>
      </div>

      <div className="modes">
        <Link href={`${base}/swipe`} className="card mode hero">
          <span className="icon">↕️</span>
          <b>넘기며 외우기</b>
          <span className="desc">알면 위로, 모르면 아래로 — 모르는 카드는 다 알 때까지 다시 나와요</span>
        </Link>
        <Link href={`${base}/write`} className="card mode">
          <span className="icon">✍️</span>
          <b>직접 쓰기</b>
          <span className="desc">보고 직접 써 보기</span>
        </Link>
        <Link href={`${base}/listen`} className="card mode">
          <span className="icon">🎧</span>
          <b>듣고 쓰기</b>
          <span className="desc">소리만 듣고 받아쓰기</span>
        </Link>
        <Link href={`${base}/quiz`} className="card mode">
          <span className="icon">❓</span>
          <b>퀴즈</b>
          <span className="desc">4지선다 10문제</span>
        </Link>
        <Link href={`${base}/exam`} className="card mode">
          <span className="icon">📝</span>
          <b>모의시험</b>
          <span className="desc">제한 시간 실전 연습</span>
        </Link>
        <Link href={`${base}/quiz?wrong=1`} className="card mode wide" aria-disabled={!wrong.length} style={{ opacity: wrong.length ? 1 : 0.5, pointerEvents: wrong.length ? undefined : "none" }}>
          <span className="icon">🔁</span>
          <b>오답 다시 풀기</b>
          <span className="desc">틀린 카드 {wrong.length}장</span>
        </Link>
      </div>

      {wrong.length > 0 && (
        <div className="card stack">
          <b>오답 노트</b>
          {wrong.map((c) => (
            <div key={c.id} className="row" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <div style={{ flex: 1 }}>
                <b>{c.front}</b> <span className="muted">— {c.back}</span>
              </div>
              <button className="btn small ghost" onClick={() => record([{ cardId: c.id, type: "clear" }])}>외웠어요 ✓</button>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <b>카드 목록</b>
        <table className="table" style={{ marginTop: 8 }}>
          <thead><tr><th>{deck.frontLabel}</th><th>{deck.backLabel}</th>{loggedIn && <th></th>}</tr></thead>
          <tbody>
            {deck.cards.map((c) => {
              const p = progress.get(c.id);
              return (
                <tr key={c.id}>
                  <td style={{ fontWeight: 600 }}>{c.front}</td>
                  <td>{c.back}{c.note && <div className="muted" style={{ fontSize: ".8rem" }}>{c.note}</div>}</td>
                  {loggedIn && <td>{p?.known ? <span className="pill ok">외움</span> : p?.lastCorrect === false ? <span className="pill bad">오답</span> : null}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
