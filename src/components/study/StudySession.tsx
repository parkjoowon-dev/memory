"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { shuffle } from "@/lib/client";
import { hardToType } from "@/lib/grade";
import { resolveLang, speechSupported, stopSpeaking } from "@/lib/speech";
import { modeForBox, type StepMode } from "@/lib/srs";
import { StepChoice, StepFlash, StepType, type StepCard } from "./Steps";

export interface SessionCard extends StepCard {
  deckId: string;
  deckTitle?: string;
  box: number;
}

export type ModePolicy = "auto" | "type" | "listen" | "choice" | "flash";

interface Item {
  key: string;
  card: SessionCard;
  mode: StepMode;
  retry: boolean;
}

export interface SessionResult {
  total: number;
  firstTryCorrect: number;
  retries: number;
  wrongCards: SessionCard[];
}

/** 같은 세트가 연달아 나오지 않게 섞는다 (섞어서 학습 · interleaving) */
export function interleave<T extends { deckId: string }>(cards: T[]): T[] {
  const groups = new Map<string, T[]>();
  for (const c of shuffle(cards)) groups.set(c.deckId, [...(groups.get(c.deckId) ?? []), c]);
  const out: T[] = [];
  let last = "";
  while (out.length < cards.length) {
    // 남은 게 가장 많은 세트부터, 바로 앞과 다른 세트로
    const order = [...groups.entries()].filter(([, l]) => l.length).sort((a, b) => b[1].length - a[1].length);
    const pick = order.find(([id]) => id !== last) ?? order[0];
    out.push(pick[1].shift()!);
    last = pick[0];
  }
  return out;
}

const canListen = (c: SessionCard) =>
  speechSupported() && !hardToType(c.front) && !!resolveLang(c.frontLang, c.front);

function chooseMode(card: SessionCard, policy: ModePolicy, canChoice: boolean): StepMode {
  if (policy === "auto") return modeForBox(card.box, { canChoice, canListen: canListen(card) });
  if (policy === "listen") return canListen(card) ? "listen" : "type";
  if (policy === "choice") return canChoice ? "choice" : "flash";
  return policy;
}

export default function StudySession({
  cards,
  pools,
  policy,
  onRecord,
  onFinish,
}: {
  cards: SessionCard[];
  /** deckId → 같은 세트 카드들 (4지선다 보기) */
  pools: Record<string, { id: string; front: string; back: string }[]>;
  policy: ModePolicy;
  /** 카드마다 첫 시도 결과만 (간격 반복 단계에 반영) */
  onRecord: (card: SessionCard, correct: boolean) => void;
  onFinish: (r: SessionResult) => void;
}) {
  const optionsFor = useCallback(
    (card: SessionCard) => {
      const pool = (pools[card.deckId] ?? []).filter((p) => p.id !== card.id && p.back.trim() !== card.back.trim());
      const seen = new Set([card.back.trim()]);
      const wrong: { id: string; label: string }[] = [];
      for (const p of shuffle(pool)) {
        if (wrong.length >= 3) break;
        if (seen.has(p.back.trim())) continue;
        seen.add(p.back.trim());
        wrong.push({ id: p.id, label: p.back });
      }
      return wrong;
    },
    [pools],
  );

  const initial = useMemo<Item[]>(
    () =>
      interleave(cards).map((c) => ({
        key: c.id + ":0",
        card: c,
        mode: chooseMode(c, policy, optionsFor(c).length >= 1),
        retry: false,
      })),
    // 세션 시작 때 한 번만 정한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [queue, setQueue] = useState<Item[]>(initial);
  const [idx, setIdx] = useState(0);
  const first = useRef(new Map<string, boolean>());
  const [retries, setRetries] = useState(0);
  const options = useMemo(() => {
    const it = queue[idx];
    if (!it || it.mode !== "choice") return [];
    return shuffle([{ id: it.card.id, label: it.card.back }, ...optionsFor(it.card)]);
  }, [queue, idx, optionsFor]);

  const total = cards.length;
  const doneCount = [...first.current.values()].length;
  const item = queue[idx];

  const finish = (q: Item[]) => {
    stopSpeaking();
    const wrongIds = new Set([...first.current.entries()].filter(([, ok]) => !ok).map(([id]) => id));
    onFinish({
      total,
      firstTryCorrect: [...first.current.values()].filter(Boolean).length,
      retries,
      wrongCards: cards.filter((c) => wrongIds.has(c.id)),
    });
    void q;
  };

  const handled = useRef(new Set<string>());
  const onDone = (correct: boolean) => {
    const it = queue[idx];
    if (!it || handled.current.has(it.key)) return; // Enter·클릭이 겹쳐도 한 번만
    handled.current.add(it.key);
    if (!first.current.has(it.card.id)) {
      first.current.set(it.card.id, correct);
      onRecord(it.card, correct);
    }
    let q = queue;
    if (!correct) {
      // 몇 장 뒤에 다시 (바로 다음은 피해서). 다시 나올 땐 한 단계 쉬운 방식으로 확인
      const retryMode: StepMode = it.mode === "listen" ? "type" : it.mode;
      const at = Math.min(queue.length, idx + 4);
      q = [...queue.slice(0, at), { key: it.card.id + ":" + (idx + 1), card: it.card, mode: retryMode, retry: true }, ...queue.slice(at)];
      setQueue(q);
      setRetries((r) => r + 1);
    }
    if (idx + 1 >= q.length) finish(q);
    else setIdx(idx + 1);
  };

  if (!item) return null;

  const answerSide: "front" | "back" = hardToType(item.card.front) ? "back" : "front";
  const MODE_LABEL: Record<StepMode, string> = { flash: "보고 떠올리기", choice: "고르기", type: "직접 쓰기", listen: "듣고 쓰기" };

  return (
    <div className="stack">
      <div className="row muted" style={{ fontSize: ".85rem" }}>
        <span className="pill accent">{MODE_LABEL[item.mode]}</span>
        {item.retry && <span className="pill bad">다시</span>}
        {item.card.box === 0 && !item.retry && <span className="pill ok">새 카드</span>}
        <div className="spacer" />
        {item.card.deckTitle && <span className="deck-chip">{item.card.deckTitle}</span>}
        <span>{Math.min(doneCount + (first.current.has(item.card.id) ? 0 : 1), total)} / {total}</span>
      </div>
      <div className="progress"><div style={{ width: `${(doneCount / Math.max(1, total)) * 100}%` }} /></div>
      {item.mode === "flash" && <StepFlash key={item.key} card={item.card} onDone={onDone} />}
      {item.mode === "choice" && <StepChoice key={item.key} card={item.card} options={options} onDone={onDone} />}
      {(item.mode === "type" || item.mode === "listen") && (
        <StepType key={item.key} card={item.card} answerSide={item.mode === "listen" ? "front" : answerSide} listen={item.mode === "listen"} onDone={onDone} />
      )}
    </div>
  );
}
