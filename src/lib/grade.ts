/**
 * 직접 쓰기 채점. 띄어쓰기·대소문자·문장부호·전각/반각 차이는 무시한다.
 * 답에 "여행, 여정" / "a / b" / "x; y" 처럼 여러 답이 있으면 하나만 맞아도 정답.
 * 괄호 안 설명 "(기억이) 입안에서 맴돌아" 은 없어도 정답.
 */

export function normalize(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[\s　]+/g, "")
    .replace(/[.,!?;:'"“”「」『』()（）\[\]{}…·~\-–—_/\\。、！？]/g, "");
}

function variants(answer: string): string[] {
  const out = new Set<string>();
  const base = answer.trim();
  const add = (s: string) => {
    const n = normalize(s);
    if (n) out.add(n);
  };
  add(base);
  add(base.replace(/\([^)]*\)|（[^）]*）/g, "")); // 괄호 설명 빼고
  for (const part of base.split(/\s*[,/;、，]\s*/)) {
    add(part);
    add(part.replace(/\([^)]*\)|（[^）]*）/g, ""));
  }
  return [...out];
}

export interface GradeResult {
  correct: boolean;
  /** 틀렸을 때, 가장 가까운 답과의 거리 (글자 수) */
  distance: number;
  closest: string;
}

export function levenshtein(a: string, b: string): number {
  const A = [...a], Bc = [...b];
  const dp = Array.from({ length: A.length + 1 }, (_, i) => [i, ...Array(Bc.length).fill(0)]);
  for (let j = 1; j <= Bc.length; j++) dp[0][j] = j;
  for (let i = 1; i <= A.length; i++)
    for (let j = 1; j <= Bc.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (A[i - 1] === Bc[j - 1] ? 0 : 1));
  return dp[A.length][Bc.length];
}

export function grade(input: string, answer: string): GradeResult {
  const n = normalize(input);
  const vs = variants(answer);
  if (!n) return { correct: false, distance: Infinity, closest: answer };
  if (vs.includes(n)) return { correct: true, distance: 0, closest: answer };
  let best = Infinity;
  for (const v of vs) best = Math.min(best, levenshtein(n, v));
  return { correct: false, distance: best, closest: answer };
}

/** 글자 단위 비교 (정답 기준으로 맞은 글자/틀린 글자 표시용) */
export function diffChars(input: string, answer: string): { ch: string; ok: boolean }[] {
  const a = [...input.trim()], b = [...answer.trim()];
  // LCS 로 정답 글자 중 맞게 쓴 것을 표시
  const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      dp[i][j] = a[i].toLowerCase() === b[j].toLowerCase() ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const hit = new Set<number>();
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i].toLowerCase() === b[j].toLowerCase()) { hit.add(j); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return b.map((ch, k) => ({ ch, ok: hit.has(k) || /\s/.test(ch) }));
}

/** 이 글을 폰 키보드로 치기 어려운가 (한자만 있는 경우 등) */
export function hardToType(s: string): boolean {
  const t = s.replace(/[\s\p{P}]/gu, "");
  if (!t) return true;
  const han = [...t].filter((c) => /\p{Script=Han}/u.test(c)).length;
  const kana = /[぀-ヿ]/.test(t);
  return han / [...t].length > 0.5 && !kana;
}
