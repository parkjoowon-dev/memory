"use client";

import { useEffect, useState } from "react";
import { hasVoice, resolveLang, speak, speechSupported } from "@/lib/speech";

/** 🔊 버튼. 언어 설정이 none 이거나 글자로 언어를 알 수 없으면 그리지 않는다 */
export default function SpeakButton({ text, lang, className = "" }: { text: string; lang?: string; className?: string }) {
  const [mounted, setMounted] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => setMounted(true), []);
  const resolved = resolveLang(lang, text);
  if (!mounted || !resolved || !speechSupported()) return null;
  return (
    <span className={`speak-wrap ${className}`}>
      <button
        type="button"
        className="speak-btn"
        aria-label="발음 듣기"
        // 카드 위에 있을 때 뒤집기·드래그로 넘어가지 않게
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          if (!hasVoice(resolved)) {
            setMsg("이 기기에 해당 언어 음성이 없어요");
            setTimeout(() => setMsg(null), 2000);
          }
          speak(text, resolved);
        }}
      >
        🔊
      </button>
      {msg && <span className="speak-msg">{msg}</span>}
    </span>
  );
}
