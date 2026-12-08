"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, shrinkImage } from "@/lib/client";
import { parseCards, type SplitMode } from "@/lib/parse";
import { LANGS } from "@/lib/speech";
import type { Category, DeckDetail } from "@/lib/types";

interface Row {
  key: string;
  id?: string;
  front: string;
  back: string;
  note: string;
}

interface OcrResponse {
  lines: string[];
  note: string;
  remaining: number;
}

const key = () => crypto.randomUUID();

const kstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

/** 폴더를 트리 순서로, 깊이와 함께 */
function flattenTree(cats: Category[]) {
  const out: { c: Category; depth: number }[] = [];
  const kids = (pid: string | null) =>
    cats.filter((c) => c.parentId === pid).sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));
  const walk = (pid: string | null, depth: number) => kids(pid).forEach((c) => { out.push({ c, depth }); walk(c.id, depth + 1); });
  walk(null, 0);
  return out;
}

export default function DeckEditor({ initial, initialCategoryId }: { initial?: DeckDetail; initialCategoryId?: string | null }) {
  const router = useRouter();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [frontLabel, setFrontLabel] = useState(initial?.frontLabel ?? "앞면");
  const [backLabel, setBackLabel] = useState(initial?.backLabel ?? "뒷면");
  const [isPublic, setIsPublic] = useState(initial?.isPublic ?? false);
  const [categoryId, setCategoryId] = useState<string | null>(initial ? initial.categoryId : initialCategoryId ?? null);
  const [studyDate, setStudyDate] = useState(initial?.studyDate ?? kstToday());
  const [cats, setCats] = useState<Category[]>([]);
  useEffect(() => {
    api<{ categories: Category[] }>("/api/categories").then((r) => setCats(r.categories)).catch(() => {});
  }, []);
  const tree = useMemo(() => flattenTree(cats), [cats]);
  const addFolder = async () => {
    const parent = cats.find((c) => c.id === categoryId);
    const name = prompt(parent ? `'${parent.name}' 안에 만들 폴더 이름` : "새 폴더 이름 (예: 5학년)");
    if (!name?.trim()) return;
    try {
      const c = await api<Category>("/api/categories", { method: "POST", body: JSON.stringify({ name, parentId: categoryId }) });
      setCats((cs) => [...cs, c]);
      setCategoryId(c.id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "폴더 만들기 실패");
    }
  };
  const [frontLang, setFrontLang] = useState(initial?.frontLang ?? "auto");
  const [backLang, setBackLang] = useState(initial?.backLang ?? "auto");
  const [rows, setRows] = useState<Row[]>(
    initial?.cards.map((c) => ({ key: c.id, id: c.id, front: c.front, back: c.back, note: c.note })) ?? [],
  );
  const [text, setText] = useState("");
  const [mode, setMode] = useState<SplitMode>("auto");
  const [swap, setSwap] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [info, setInfo] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [previews, setPreviews] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  /** 사진 → AI가 글자만 텍스트로 옮긴다. 결과는 아래 텍스트 칸에 붙는다 */
  const handleFiles = async (files: FileList | File[]) => {
    const list = [...files].filter((f) => f.type.startsWith("image/")).slice(0, 5);
    if (!list.length) return;
    setErr(null);
    setInfo([]);
    setPreviews(list.map((f) => URL.createObjectURL(f)));
    setBusy(`사진 ${list.length}장의 글자를 읽는 중…`);
    try {
      // 서버(Vercel) 요청 한도 4.5MB 때문에 사진은 한 장씩 보낸다
      let total = 0;
      let remaining = 0;
      const msgs: string[] = [];
      for (const [n, f] of list.entries()) {
        if (list.length > 1) setBusy(`사진 ${n + 1}/${list.length}장의 글자를 읽는 중…`);
        const fd = new FormData();
        fd.append("image", await shrinkImage(f), "photo.jpg");
        try {
          const r = await api<OcrResponse>("/api/extract", { method: "POST", body: fd });
          setText((t) => (t.trim() ? t.trimEnd() + "\n" : "") + r.lines.join("\n"));
          total += r.lines.length;
          remaining = r.remaining;
          if (r.note) msgs.push(list.length > 1 ? `사진 ${n + 1}: ${r.note}` : r.note);
        } catch (e) {
          msgs.push(`${list.length > 1 ? `사진 ${n + 1}: ` : ""}${e instanceof Error ? e.message : "읽기 실패"}`);
          if (e instanceof Error && /사용 횟수/.test(e.message)) break;
        }
      }
      if (total) msgs.unshift(`${total}줄을 읽었어요. 확인하고 고친 뒤 '카드로 추가'를 누르세요. (오늘 남은 사진 읽기 ${remaining}회)`);
      setInfo(msgs);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "사진 읽기 실패");
    } finally {
      setBusy(null);
    }
  };

  // 앞뒷면 이름과 같은 줄(표 머리글 "단어 - 뜻")은 카드로 만들지 않는다
  const parsed = (() => {
    const r = parseCards(text, mode, swap);
    const isHeader = (c: { front: string; back: string }) => c.front === frontLabel.trim() && c.back === backLabel.trim();
    return { cards: r.cards.filter((c) => !isHeader(c)), skipped: r.skipped };
  })();
  const addParsed = () => {
    const existing = new Set(rows.map((x) => x.front.trim()));
    const fresh = parsed.cards.filter((c) => !existing.has(c.front));
    setRows((rs) => [...rs, ...fresh.map((c) => ({ key: key(), front: c.front, back: c.back, note: "" }))]);
    setInfo([`카드 ${fresh.length}장을 추가했어요${parsed.cards.length > fresh.length ? ` (이미 있는 ${parsed.cards.length - fresh.length}장 제외)` : ""}.`]);
    setText(parsed.skipped.join("\n"));
    setPreviews([]);
  };

  const update = (k: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === k ? { ...r, ...patch } : r)));
  const move = (i: number, d: number) =>
    setRows((rs) => {
      const j = i + d;
      if (j < 0 || j >= rs.length) return rs;
      const a = [...rs];
      [a[i], a[j]] = [a[j], a[i]];
      return a;
    });

  const valid = rows.filter((r) => r.front.trim() && r.back.trim());

  const save = async () => {
    setErr(null);
    if (!valid.length) return setErr("앞면과 뒷면이 모두 있는 카드가 한 장 이상 필요합니다.");
    setBusy("저장 중…");
    const body = JSON.stringify({
      title, description, frontLabel, backLabel, frontLang, backLang, isPublic, categoryId, studyDate,
      cards: valid.map(({ id, front, back, note }) => ({ id, front, back, note })),
    });
    try {
      if (initial) {
        await api(`/api/decks/${initial.id}`, { method: "PUT", body });
        router.push(`/d/${initial.id}`);
      } else {
        const r = await api<{ id: string }>("/api/decks", { method: "POST", body });
        router.push(`/d/${r.id}`);
      }
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "저장 실패");
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!initial || !confirm(`'${initial.title}' 세트를 지울까요? 카드와 기록이 모두 사라집니다.`)) return;
    try {
      await api(`/api/decks/${initial.id}`, { method: "DELETE" });
      router.push(initial.categoryId ? `/?c=${initial.categoryId}` : "/");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "삭제 실패");
    }
  };

  return (
    <div className="stack">
      <div className="card stack">
        <label className="field">
          세트 이름
          <input className="input" value={title} maxLength={100} placeholder="예: 영어 단어 Day 3" onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">
          설명 (선택)
          <input className="input" value={description} maxLength={500} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div className="grid-2">
          <label className="field">
            앞면 이름
            <input className="input" value={frontLabel} maxLength={20} placeholder="단어" onChange={(e) => setFrontLabel(e.target.value)} />
          </label>
          <label className="field">
            뒷면 이름
            <input className="input" value={backLabel} maxLength={20} placeholder="뜻" onChange={(e) => setBackLabel(e.target.value)} />
          </label>
        </div>
        <div className="grid-2">
          <label className="field">
            🔊 앞면 읽는 언어
            <select className="input" value={frontLang} onChange={(e) => setFrontLang(e.target.value)}>
              {LANGS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
          </label>
          <label className="field">
            🔊 뒷면 읽는 언어
            <select className="input" value={backLang} onChange={(e) => setBackLang(e.target.value)}>
              {LANGS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
          </label>
        </div>
        <div className="grid-2">
          <label className="field">
            📁 폴더
            <div className="row" style={{ gap: 6 }}>
              <select className="input" value={categoryId ?? ""} onChange={(e) => setCategoryId(e.target.value || null)}>
                <option value="">(폴더 없음)</option>
                {tree.map(({ c, depth }) => (
                  <option key={c.id} value={c.id}>{"\u00a0\u00a0".repeat(depth)}{depth ? "└ " : ""}{c.name}</option>
                ))}
              </select>
              <button type="button" className="btn small" onClick={addFolder} title="이 안에 새 폴더">+</button>
            </div>
          </label>
          <label className="field">
            📅 학습 날짜
            <input className="input" type="date" value={studyDate} onChange={(e) => setStudyDate(e.target.value || kstToday())} />
          </label>
        </div>
        <label className="row" style={{ fontSize: ".9rem" }}>
          <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
          공개 세트 — 링크가 있는 누구나 보고 게임할 수 있어요
        </label>
      </div>

      <div className="card stack">
        <b>📝 텍스트로 카드 추가</b>
        <p className="muted" style={{ margin: 0, fontSize: ".85rem" }}>
          한 줄에 카드 한 장. <code>사과 - apple</code>, <code>apple: 사과</code>, 탭 등으로 앞·뒷면을 나눠요.
          단어장을 사진으로 찍으면 글자를 읽어 여기에 넣어 줘요.
        </p>
        <div className="grid-2">
          <button className="btn" onClick={() => cameraRef.current?.click()} disabled={!!busy}>📷 사진 찍어 읽기</button>
          <button className="btn" onClick={() => fileRef.current?.click()} disabled={!!busy}>🖼 사진 골라 읽기</button>
        </div>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files) handleFiles(e.target.files); e.target.value = ""; }} />
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { if (e.target.files) handleFiles(e.target.files); e.target.value = ""; }} />
        {previews.length > 0 && (
          <div className="row wrap" style={{ justifyContent: "center" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {previews.map((p) => <img key={p} src={p} alt="" className="preview-img" />)}
          </div>
        )}
        {busy && <div className="pill accent busy">{busy}</div>}
        <textarea
          className={`input textarea ${drag ? "drag" : ""}`}
          rows={8}
          placeholder={"사과 - apple\n강 - river\n산 - mountain"}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); setDrag(false); if (!busy) handleFiles(e.dataTransfer.files); } }}
        />
        <div className="row wrap" style={{ fontSize: ".85rem" }}>
          <select className="input" style={{ width: "auto", minHeight: 32, padding: "2px 8px" }} value={mode} onChange={(e) => setMode(e.target.value as SplitMode)}>
            <option value="auto">한 줄 = 카드 한 장</option>
            <option value="alternate">두 줄 = 카드 한 장 (앞, 뒤 번갈아)</option>
          </select>
          <label className="row"><input type="checkbox" checked={swap} onChange={(e) => setSwap(e.target.checked)} />앞뒤 바꾸기</label>
        </div>
        {text.trim() && (
          <div className="muted" style={{ fontSize: ".85rem" }}>
            {parsed.cards.length > 0 && <>미리보기: <b>{parsed.cards[0].front}</b> → {parsed.cards[0].back}{parsed.cards.length > 1 && " …"} · </>}
            카드 {parsed.cards.length}장{parsed.skipped.length > 0 && <span className="error"> · 나누지 못한 줄 {parsed.skipped.length}개 (그대로 남겨 둠)</span>}
          </div>
        )}
        <button className="btn primary" onClick={addParsed} disabled={!parsed.cards.length || !!busy}>카드 {parsed.cards.length}장 추가</button>
        {info.map((n, i) => <p key={i} className="muted" style={{ margin: 0, fontSize: ".85rem" }}>ℹ️ {n}</p>)}
      </div>

      <div className="card stack">
        <div className="row">
          <b>카드 {valid.length}장</b>
          <div className="spacer" />
          <button className="btn small" onClick={() => setRows((rs) => [...rs, { key: key(), front: "", back: "", note: "" }])}>+ 직접 추가</button>
        </div>
        {rows.length === 0 && <p className="muted" style={{ margin: 0 }}>사진을 올리거나 직접 추가하세요.</p>}
        {rows.map((r, i) => (
          <div key={r.key} className="edit-row">
            <div className="edit-num muted">
              {i + 1}
            </div>
            <div className="edit-fields">
              <input className="input" placeholder={frontLabel || "앞면"} value={r.front} maxLength={500} onChange={(e) => update(r.key, { front: e.target.value })} />
              <input className="input" placeholder={backLabel || "뒷면"} value={r.back} maxLength={1000} onChange={(e) => update(r.key, { back: e.target.value })} />
              <input className="input note" placeholder="메모·예문 (선택)" value={r.note} maxLength={1000} onChange={(e) => update(r.key, { note: e.target.value })} />
            </div>
            <div className="edit-actions">
              <button className="btn small ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="위로">↑</button>
              <button className="btn small ghost" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="아래로">↓</button>
              <button className="btn small ghost danger" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} aria-label="삭제">✕</button>
            </div>
          </div>
        ))}
      </div>

      {err && <p className="error">{err}</p>}
      <div className="row sticky-actions">
        {initial && <button className="btn ghost danger" onClick={remove}>세트 삭제</button>}
        <div className="spacer" />
        <button className="btn ghost" onClick={() => router.back()}>취소</button>
        <button className="btn primary" onClick={save} disabled={!!busy}>저장</button>
      </div>
    </div>
  );
}
