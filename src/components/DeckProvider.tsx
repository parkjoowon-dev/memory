"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { api } from "@/lib/client";
import type { DeckDetail, Progress, ProgressEvent } from "@/lib/types";

interface DeckCtx {
  deck: DeckDetail;
  loggedIn: boolean;
  progress: Map<string, Progress>;
  /** 화면을 바로 바꾸고 서버 저장은 뒤에서 (로그인했을 때만) */
  record: (events: ProgressEvent[]) => void;
  saveError: string | null;
}

const Ctx = createContext<DeckCtx | null>(null);

function applyLocal(p: Progress | undefined, e: ProgressEvent, cardId: string): Progress {
  const base: Progress = p ?? { cardId, known: false, correctCount: 0, wrongCount: 0, lastCorrect: null, updatedAt: "" };
  const now = new Date().toISOString();
  if (e.type === "known") return { ...base, known: e.value, updatedAt: now };
  if (e.type === "clear") return { ...base, lastCorrect: null, updatedAt: now };
  return {
    ...base,
    correctCount: base.correctCount + (e.correct ? 1 : 0),
    wrongCount: base.wrongCount + (e.correct ? 0 : 1),
    lastCorrect: e.correct,
    updatedAt: now,
  };
}

export function DeckProvider({ initial, loggedIn, children }: { initial: DeckDetail; loggedIn: boolean; children: React.ReactNode }) {
  const [deck] = useState(initial);
  const [progress, setProgress] = useState(() => new Map(initial.progress.map((p) => [p.cardId, p])));
  const [saveError, setSaveError] = useState<string | null>(null);

  const record = useCallback(
    (events: ProgressEvent[]) => {
      if (!events.length) return;
      setProgress((prev) => {
        const next = new Map(prev);
        for (const e of events) next.set(e.cardId, applyLocal(next.get(e.cardId), e, e.cardId));
        return next;
      });
      if (!loggedIn) return;
      api(`/api/decks/${deck.id}/progress`, { method: "POST", keepalive: true, body: JSON.stringify({ events }) })
        .then(() => setSaveError(null))
        .catch((e) => setSaveError(e.message));
    },
    [deck.id, loggedIn],
  );


  const value = useMemo(
    () => ({ deck, loggedIn, progress, record, saveError }),
    [deck, loggedIn, progress, record, saveError],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDeck() {
  const v = useContext(Ctx);
  if (!v) throw new Error("DeckProvider 밖에서 useDeck을 썼습니다.");
  return v;
}
