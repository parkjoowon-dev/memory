/**
 * 간격 반복 (라이트너 상자 방식).
 * box 0 = 새 카드(아직 안 봄), 1~5 = 단계. 맞히면 한 단계 올라가고 간격이 늘어난다. 틀리면 1단계로.
 * 같은 날 여러 번 맞혀도 단계는 하루에 한 번만 오른다(벼락치기로 단계를 올리지 않게).
 */
export const MAX_BOX = 5;
export const INTERVAL_DAYS: Record<number, number> = { 1: 1, 2: 3, 3: 7, 4: 14, 5: 30 };
export const BOX_LABEL: Record<number, string> = { 0: "새 카드", 1: "1단계", 2: "2단계", 3: "3단계", 4: "4단계", 5: "5단계(장기)" };

/** YYYY-MM-DD 에 n 일 더하기 */
export function addDays(day: string, n: number): string {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export interface SrsState {
  box: number;
  dueDate: string | null;
  lastReviewed: string | null;
}

export function srsNext(prev: SrsState, correct: boolean, today: string): SrsState {
  if (!correct) return { box: 1, dueDate: addDays(today, 1), lastReviewed: today };
  if (prev.lastReviewed === today && prev.box > 0) return { ...prev }; // 오늘 이미 올렸다
  const box = Math.min(prev.box + 1, MAX_BOX);
  return { box, dueDate: addDays(today, INTERVAL_DAYS[box]), lastReviewed: today };
}

/** 3단계 이상이면 "외웠다"로 본다 */
export const isLearned = (box: number) => box >= 3;

export type StepMode = "flash" | "choice" | "type" | "listen";

/** 카드 단계에 맞는 방식 (점점 어려워진다: 보기 → 고르기 → 쓰기 → 듣고 쓰기) */
export function modeForBox(box: number, opts: { canChoice: boolean; canListen: boolean; rnd?: number }): StepMode {
  const r = opts.rnd ?? Math.random();
  if (box <= 0) return "flash";
  if (box === 1) return opts.canChoice ? "choice" : "flash";
  if (box >= 3 && opts.canListen && r < 0.5) return "listen";
  return "type";
}
