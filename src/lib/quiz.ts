import { shuffle } from "./client";
import type { Card } from "./types";

export type Direction = "front-to-back" | "back-to-front";

export interface Question {
  card: Card;
  direction: Direction;
  prompt: string;
  choices: { id: string; label: string }[];
  answerId: string;
}

/** 정답과 같은 글이 보기에 겹치지 않게 오답 3개를 고른다 */
export function makeQuestion(card: Card, pool: Card[], direction: Direction): Question {
  const answerOf = (c: Card) => (direction === "front-to-back" ? c.back : c.front);
  const used = new Set([answerOf(card).trim()]);
  const wrong: Card[] = [];
  for (const c of shuffle(pool)) {
    if (wrong.length >= 3) break;
    const a = answerOf(c).trim();
    if (c.id === card.id || used.has(a)) continue;
    used.add(a);
    wrong.push(c);
  }
  return {
    card,
    direction,
    prompt: direction === "front-to-back" ? card.front : card.back,
    choices: shuffle([card, ...wrong]).map((c) => ({ id: c.id, label: answerOf(c) })),
    answerId: card.id,
  };
}

export type DirectionMode = Direction | "mixed";

export function makeQuiz(targets: Card[], pool: Card[], count: number, mode: DirectionMode): Question[] {
  return shuffle(targets)
    .slice(0, count)
    .map((c) =>
      makeQuestion(c, pool, mode === "mixed" ? (Math.random() < 0.5 ? "front-to-back" : "back-to-front") : mode),
    );
}
