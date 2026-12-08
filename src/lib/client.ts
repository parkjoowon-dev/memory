"use client";

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body instanceof FormData ? init?.headers : { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? `요청 실패 (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 휴대폰 사진은 크므로 긴 변 1600px JPEG로 줄여 보낸다 (Claude 이미지 한도 5MB) */
export async function shrinkImage(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("사진 변환 실패"))), "image/jpeg", 0.88),
  );
}

/** 글 길이에 따라 카드 글자 크기를 줄인다 */
export function sizeClass(text: string) {
  const n = [...text].length;
  if (n <= 2) return "fs-xl";
  if (n <= 6) return "fs-l";
  if (n <= 16) return "fs-m";
  if (n <= 40) return "fs-s";
  return "fs-xs";
}

export function fmtTime(sec: number) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** 받침에 따라 은/는, 을/를 등을 붙인다 */
export function josa(word: string, pair: "은는" | "을를" | "이가" | "와과") {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0) - 0xac00;
  const hasFinal = code >= 0 && code <= 11171 ? code % 28 !== 0 : false;
  const [withFinal, without] = pair === "와과" ? ["과", "와"] : [pair[0], pair[1]];
  return word + (hasFinal ? withFinal : without);
}

/** 보기들은 가장 긴 글에 맞춰 같은 크기로 */
export function choiceSize(labels: string[]) {
  return sizeClass(labels.reduce((a, b) => ([...b].length > [...a].length ? b : a), ""));
}
