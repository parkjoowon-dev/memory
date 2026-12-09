"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { api } from "@/lib/client";
import type { Category, DeckSummary } from "@/lib/types";

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
export function fmtDate(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  const w = WEEK[new Date(Date.UTC(y, m - 1, day)).getUTCDay()];
  const thisYear = new Date().getFullYear();
  return `${y !== thisYear ? `${y}년 ` : ""}${m}월 ${day}일 (${w})`;
}

/** 내 세트: 폴더(카테고리) → 그 안의 세트를 학습 날짜별로 */
export default function Library({ decks, categories: initialCats }: { decks: DeckSummary[]; categories: Category[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const [cats, setCats] = useState(initialCats);
  const byId = useMemo(() => new Map(cats.map((c) => [c.id, c])), [cats]);
  const cur = params.get("c");
  const current = cur && byId.has(cur) ? cur : null;
  const [err, setErr] = useState<string | null>(null);

  const path = useMemo(() => {
    const out: Category[] = [];
    let id = current;
    for (let i = 0; id && i < 20; i++) {
      const c = byId.get(id);
      if (!c) break;
      out.unshift(c);
      id = c.parentId;
    }
    return out;
  }, [current, byId]);

  const children = cats.filter((c) => c.parentId === current).sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));
  const here = decks.filter((d) => (d.categoryId && byId.has(d.categoryId) ? d.categoryId : null) === current);

  // 폴더 안(하위 폴더 포함)의 세트 통계
  const descendants = useMemo(() => {
    const kids = new Map<string | null, string[]>();
    cats.forEach((c) => kids.set(c.parentId, [...(kids.get(c.parentId) ?? []), c.id]));
    const all = (id: string): string[] => [id, ...(kids.get(id) ?? []).flatMap(all)];
    return (id: string) => new Set(all(id));
  }, [cats]);
  const statsOf = (id: string) => {
    const set = descendants(id);
    const ds = decks.filter((d) => d.categoryId && set.has(d.categoryId));
    const cards = ds.reduce((s, d) => s + d.cardCount, 0);
    const known = ds.reduce((s, d) => s + d.knownCount, 0);
    return { decks: ds.length, cards, known };
  };

  const byDate = useMemo(() => {
    const m = new Map<string, DeckSummary[]>();
    for (const d of here) m.set(d.studyDate, [...(m.get(d.studyDate) ?? []), d]);
    return [...m.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, list]) => [date, list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))] as const);
  }, [here]);

  const go = (id: string | null) => router.push(id ? `/?c=${id}` : "/", { scroll: false });

  const addFolder = async () => {
    const name = prompt(path.length ? `'${path[path.length - 1].name}' 안에 만들 폴더 이름` : "새 폴더 이름 (예: 5학년)");
    if (!name?.trim()) return;
    setErr(null);
    try {
      const c = await api<Category>("/api/categories", { method: "POST", body: JSON.stringify({ name, parentId: current }) });
      setCats((cs) => [...cs, c]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "만들기 실패");
    }
  };
  const rename = async (c: Category) => {
    const name = prompt("폴더 이름 바꾸기", c.name);
    if (!name?.trim() || name.trim() === c.name) return;
    setErr(null);
    try {
      await api(`/api/categories/${c.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
      setCats((cs) => cs.map((x) => (x.id === c.id ? { ...x, name: name.trim() } : x)));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "바꾸기 실패");
    }
  };
  const remove = async (c: Category) => {
    if (!confirm(`'${c.name}' 폴더를 지울까요?\n안에 있는 폴더와 세트는 지워지지 않고 한 단계 위로 옮겨져요.`)) return;
    setErr(null);
    try {
      await api(`/api/categories/${c.id}`, { method: "DELETE" });
      setCats((cs) => cs.filter((x) => x.id !== c.id).map((x) => (x.parentId === c.id ? { ...x, parentId: c.parentId } : x)));
      if (current === c.id) go(c.parentId);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "지우기 실패");
    }
  };

  const newHref = current ? `/new?c=${current}` : "/new";

  return (
    <div className="stack">
      <div className="row wrap crumbs">
        <button className={`crumb ${!current ? "on" : ""}`} onClick={() => go(null)}>📚 내 세트</button>
        {path.map((c) => (
          <span key={c.id} className="row" style={{ gap: 4 }}>
            <span className="muted">›</span>
            <button className={`crumb ${c.id === current ? "on" : ""}`} onClick={() => go(c.id)}>{c.name}</button>
          </span>
        ))}
        <div className="spacer" />
        {current && (
          <>
            <button className="btn small ghost" onClick={() => rename(byId.get(current)!)}>이름 바꾸기</button>
            <button className="btn small ghost danger" onClick={() => remove(byId.get(current)!)}>폴더 삭제</button>
          </>
        )}
      </div>
      {err && <p className="error" style={{ margin: 0 }}>{err}</p>}

      <div className="row">
        <button className="btn small" onClick={addFolder}>📁 + 폴더</button>
        {current && <Link href={`/today?c=${current}`} className="btn small">🧠 이 폴더 복습</Link>}
        <div className="spacer" />
        <Link href={newHref} className="btn primary small">+ 새 세트</Link>
      </div>

      {children.length > 0 && (
        <div className="grid folders">
          {children.map((c) => {
            const s = statsOf(c.id);
            const pct = s.cards ? Math.round((s.known / s.cards) * 100) : 0;
            const sub = cats.filter((x) => x.parentId === c.id).length;
            return (
              <button key={c.id} className="card folder" onClick={() => go(c.id)}>
                <span className="folder-name">📁 {c.name}</span>
                <span className="meta">
                  {sub > 0 && `폴더 ${sub} · `}세트 {s.decks}{s.cards > 0 && ` · 외움 ${pct}%`}
                </span>
                {s.cards > 0 && <div className={`progress ${pct === 100 ? "ok" : ""}`}><div style={{ width: `${pct}%` }} /></div>}
              </button>
            );
          })}
        </div>
      )}

      {byDate.map(([date, list]) => (
        <div key={date} className="stack" style={{ gap: 8 }}>
          <div className="date-head">{fmtDate(date)}</div>
          {list.map((d) => {
            const pct = d.cardCount ? Math.round((d.knownCount / d.cardCount) * 100) : 0;
            return (
              <Link key={d.id} href={`/d/${d.id}`} className="card deck-row">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="title">{d.title} {d.isPublic && <span className="pill accent">공개</span>}</div>
                  <div className="meta">{d.frontLabel} → {d.backLabel} · {d.cardCount}장 · 외움 {d.knownCount}</div>
                </div>
                <div className="pct" style={{ color: pct === 100 ? "var(--ok)" : undefined }}>{pct}%</div>
              </Link>
            );
          })}
        </div>
      ))}

      {children.length === 0 && here.length === 0 && (
        <Link href={newHref} className="card hero-box" style={{ display: "block" }}>
          <div style={{ fontSize: "2.2rem" }}>{current ? "📂" : "📷"}</div>
          <b>{current ? "이 폴더는 비어 있어요" : "첫 세트를 만들어 보세요"}</b>
          <p className="muted" style={{ marginBottom: 0 }}>
            {current ? "세트를 만들거나, 위에서 폴더를 더 만들어 나눠 보세요." : "📁 + 폴더로 '5학년 › 1학기'처럼 나눠 둘 수도 있어요."}
          </p>
        </Link>
      )}
    </div>
  );
}
