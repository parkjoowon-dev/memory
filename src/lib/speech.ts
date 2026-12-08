"use client";

/**
 * 브라우저(기기) 내장 음성으로 읽기 — Web Speech API.
 * 모바일(iOS·안드로이드)은 운영체제 음성을 쓰므로 품질이 괜찮다. 키·비용 없음.
 */

export const LANGS: { value: string; label: string }[] = [
  { value: "auto", label: "자동 (글자로 판단)" },
  { value: "none", label: "읽지 않음" },
  { value: "ko-KR", label: "한국어" },
  { value: "en-US", label: "영어 (미국)" },
  { value: "en-GB", label: "영어 (영국)" },
  { value: "ja-JP", label: "일본어" },
  { value: "zh-CN", label: "중국어" },
  { value: "es-ES", label: "스페인어" },
  { value: "fr-FR", label: "프랑스어" },
  { value: "de-DE", label: "독일어" },
];

/** 글자로 언어를 짐작한다. 한자만 있으면(읽는 법을 알 수 없음) null */
export function detectLang(text: string): string | null {
  if (/[가-힣]/.test(text)) return "ko-KR";
  if (/[぀-ヿ]/.test(text)) return "ja-JP";
  if (/[a-zA-Z]/.test(text)) return "en-US";
  return null;
}

export function resolveLang(setting: string | undefined, text: string): string | null {
  if (!setting || setting === "auto") return detectLang(text);
  if (setting === "none") return null;
  return setting;
}

export function speechSupported() {
  // "있지만 값이 비어 있는" 인앱 브라우저도 있어 실제 객체·함수인지 확인한다
  try {
    return (
      typeof window !== "undefined" &&
      !!window.speechSynthesis &&
      typeof window.speechSynthesis.speak === "function" &&
      typeof window.SpeechSynthesisUtterance === "function"
    );
  } catch {
    return false;
  }
}

let voicesCache: SpeechSynthesisVoice[] = [];
let listening = false;
function voices(): SpeechSynthesisVoice[] {
  if (!speechSupported()) return [];
  try {
    if (!listening) {
      listening = true;
      // 안드로이드 Chrome 은 목록을 늦게 준다
      window.speechSynthesis.addEventListener?.("voiceschanged", () => voices());
    }
    const v = window.speechSynthesis.getVoices?.() ?? [];
    if (v.length) voicesCache = v;
  } catch {
    // 음성 목록을 못 받아도 읽기는 시도한다
  }
  return voicesCache;
}

/** 그 언어에서 가장 나은 음성 (고품질·온라인 음성 우선) */
function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  const all = voices();
  const base = lang.split("-")[0];
  const same = all.filter((v) => v.lang.replace("_", "-") === lang);
  const near = same.length ? same : all.filter((v) => v.lang.toLowerCase().startsWith(base));
  const score = (v: SpeechSynthesisVoice) =>
    (/(enhanced|premium|natural|neural|online)/i.test(v.name) ? 4 : 0) +
    (/google/i.test(v.name) ? 2 : 0) +
    (/(yuna|samantha|siri)/i.test(v.name) ? 2 : 0) +
    (v.localService ? 0 : 1);
  return near.sort((a, b) => score(b) - score(a))[0];
}

export function hasVoice(lang: string) {
  return !!pickVoice(lang) || voices().length === 0; // 목록을 아직 못 받았으면 일단 시도
}

/** 읽기. 읽고 있던 것은 멈춘다. 반환: 읽기를 시작했는지 */
export function speak(text: string, lang: string, rate = 0.9): boolean {
  if (!speechSupported() || !text.trim()) return false;
  const synth = window.speechSynthesis;
  try {
    synth.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/\s*[,/;]\s*/g, ", "));
  u.lang = lang;
  const v = pickVoice(lang);
  if (v) u.voice = v;
  u.rate = rate;
  synth.speak(u);
  return true;
  } catch {
    return false;
  }
}

export function stopSpeaking() {
  try {
    if (speechSupported()) window.speechSynthesis.cancel();
  } catch {}
}

const AUTO_KEY = "memory.autoSpeak";
export const getAutoSpeak = () => typeof window !== "undefined" && localStorage.getItem(AUTO_KEY) === "1";
export const setAutoSpeak = (on: boolean) => localStorage.setItem(AUTO_KEY, on ? "1" : "0");
