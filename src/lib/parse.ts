export type SplitMode = "auto" | "alternate";

export interface ParsedCard {
  front: string;
  back: string;
}

// 앞에 있는 것부터 찾는다. 첫 번째로 나오는 구분자에서 한 번만 나눈다.
const SEPARATORS = ["\t", " | ", " - ", " – ", " — ", " → ", "->", " => ", " = ", " : ", ": ", "：", "=", "→", "|", " -", "- "];

/** "1. ", "1) ", "① ", "- ", "• " 같은 줄머리 번호·기호를 뗀다 */
function stripBullet(line: string) {
  return line.replace(/^\s*(?:\(?\d{1,3}[.)]|[①-⑳]|[•·*▪◦]|-(?=\s))\s*/, "").trim();
}

function splitLine(line: string): ParsedCard | null {
  for (const sep of SEPARATORS) {
    const i = line.indexOf(sep);
    if (i > 0) {
      const front = line.slice(0, i).trim();
      const back = line.slice(i + sep.length).trim();
      if (front && back) return { front, back };
    }
  }
  const m = line.match(/^(.+?)\s{2,}(.+)$/); // 칸을 공백 여러 개로 띄운 경우
  return m ? { front: m[1].trim(), back: m[2].trim() } : null;
}

/** 여러 줄 텍스트 → 카드. 나누지 못한 줄은 skipped 로 돌려준다 */
export function parseCards(text: string, mode: SplitMode, swap: boolean): { cards: ParsedCard[]; skipped: string[] } {
  const lines = text.split(/\r?\n/).map(stripBullet).filter(Boolean);
  const cards: ParsedCard[] = [];
  const skipped: string[] = [];
  if (mode === "alternate") {
    for (let i = 0; i < lines.length; i += 2) {
      if (lines[i + 1] === undefined) skipped.push(lines[i]);
      else cards.push({ front: lines[i], back: lines[i + 1] });
    }
  } else {
    for (const l of lines) {
      const c = splitLine(l);
      if (c) cards.push(c);
      else skipped.push(l);
    }
  }
  return { cards: swap ? cards.map((c) => ({ front: c.back, back: c.front })) : cards, skipped };
}
