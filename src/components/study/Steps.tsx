"use client";

import { useEffect, useRef, useState } from "react";
import SpeakButton from "@/components/SpeakButton";
import { choiceSize, josa, sizeClass } from "@/lib/client";
import { diffChars, grade } from "@/lib/grade";
import { getAutoSpeak, resolveLang, speak } from "@/lib/speech";

export interface StepCard {
  id: string;
  front: string;
  back: string;
  note: string;
  frontLabel: string;
  backLabel: string;
  frontLang: string;
  backLang: string;
}

type Done = (correct: boolean) => void;

const THRESHOLD = 90;
const FLICK = 0.6;

/** 넘겨 보기: 보고 떠올린 뒤 뒤집어 확인 → 알면 위, 모르면 아래 (스스로 채점) */
export function StepFlash({ card, onDone }: { card: StepCard; onDone: Done }) {
  const [flipped, setFlipped] = useState(false);
  const [dy, setDy] = useState(0);
  const [leaving, setLeaving] = useState<"up" | "down" | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; t: number; moved: boolean } | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    if (!getAutoSpeak()) return;
    const l = resolveLang(card.frontLang, card.front);
    if (l) speak(card.front, l);
  }, [card]);

  const decide = (known: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setLeaving(known ? "up" : "down");
    setTimeout(() => onDone(known), 220);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp") { e.preventDefault(); decide(true); }
      else if (e.key === "ArrowDown") { e.preventDefault(); decide(false); }
      else if (e.key === " ") { e.preventDefault(); setFlipped((f) => !f); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const end = (e: React.PointerEvent, cancelled: boolean) => {
    const s = drag.current;
    if (!s || e.pointerId !== s.id) return;
    drag.current = null;
    const d = e.clientY - s.y;
    const v = d / Math.max(1, performance.now() - s.t);
    if (cancelled) return setDy(0);
    if (!s.moved) { setDy(0); setFlipped((f) => !f); return; }
    const vertical = Math.abs(d) > Math.abs(e.clientX - s.x);
    if (vertical && (d < -THRESHOLD || v < -FLICK)) decide(true);
    else if (vertical && (d > THRESHOLD || v > FLICK)) decide(false);
    else setDy(0);
  };

  const ty = leaving === "up" ? -600 : leaving === "down" ? 600 : dy;
  const upO = Math.min(1, Math.max(0, -ty / THRESHOLD));
  const downO = Math.min(1, Math.max(0, ty / THRESHOLD));

  return (
    <div className="stack">
      <div className="step-hint">떠올려 보고, 탭해서 확인한 뒤 <b className="ok-text">알면 위</b> · <b className="bad-text">모르면 아래</b></div>
      <div
        className={`flip swipe-card ${flipped ? "flipped" : ""}`}
        style={{ transform: `translateY(${ty}px) rotate(${ty / 40}deg)`, transition: drag.current ? "none" : "transform .22s ease-out, opacity .22s", opacity: leaving ? 0 : 1 }}
        onPointerDown={(e) => {
          if (busy.current || drag.current || (e.pointerType === "mouse" && e.button !== 0)) return;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
        }}
        onPointerMove={(e) => {
          const s = drag.current;
          if (!s || e.pointerId !== s.id) return;
          const d = e.clientY - s.y;
          if (Math.hypot(e.clientX - s.x, d) > 8) s.moved = true;
          setDy(d);
        }}
        onPointerUp={(e) => end(e, false)}
        onPointerCancel={(e) => end(e, true)}
      >
        <div className="flip-inner">
          <div className="flip-face">
            <span className="face-label">{card.frontLabel}</span>
            <SpeakButton className="face-speak" text={card.front} lang={card.frontLang} />
            <div className={`card-text ${sizeClass(card.front)}`}>{card.front}</div>
            <div className="muted" style={{ fontSize: ".8rem", marginTop: 14 }}>탭해서 뒤집기</div>
          </div>
          <div className="flip-face flip-back">
            <span className="face-label">{card.backLabel}</span>
            <SpeakButton className="face-speak" text={card.back} lang={card.backLang} />
            <div className={`card-text ${sizeClass(card.back)}`}>{card.back}</div>
            {card.note && <div className="muted card-text" style={{ fontSize: ".9rem", marginTop: 10 }}>{card.note}</div>}
          </div>
        </div>
        <div className="swipe-stamp ok" style={{ opacity: upO }}>알아요</div>
        <div className="swipe-stamp bad" style={{ opacity: downO }}>몰라요</div>
      </div>
      <div className="grid-2">
        <button className="btn" onClick={() => decide(false)}>↓ 몰라요</button>
        <button className="btn ok" onClick={() => decide(true)}>↑ 알아요</button>
      </div>
    </div>
  );
}

/** 4지선다: 앞면을 보고 뒷면 고르기 (보기는 같은 세트에서) */
export function StepChoice({
  card,
  options,
  onDone,
}: {
  card: StepCard;
  options: { id: string; label: string }[];
  onDone: Done;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const correct = picked === card.id;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (picked && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onDone(correct); }
      const n = Number(e.key);
      if (!picked && n >= 1 && n <= options.length) setPicked(options[n - 1].id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picked, correct, options, onDone]);
  const size = choiceSize(options.map((o) => o.label));
  return (
    <div className="stack">
      <div className="card q-prompt">
        <div className="muted" style={{ marginBottom: 8 }}>알맞은 {josa(card.backLabel, "을를")} 고르세요</div>
        <div className={`card-text ${sizeClass(card.front)}`} style={{ fontWeight: 700 }}>{card.front}</div>
        <div style={{ marginTop: 10 }}><SpeakButton text={card.front} lang={card.frontLang} /></div>
      </div>
      <div className="choices">
        {options.map((o) => {
          let cls = `choice ${size}`;
          if (picked && o.id === card.id) cls += " correct";
          else if (picked && o.id === picked) cls += " wrong";
          return <button key={o.id} className={cls} onClick={() => !picked && setPicked(o.id)}>{o.label}</button>;
        })}
      </div>
      {picked && <Feedback card={card} correct={correct} onNext={() => onDone(correct)} />}
    </div>
  );
}

/**
 * 직접 쓰기 / 듣고 쓰기.
 * - type: 프롬프트(보이는 면)를 보고 답(다른 면)을 쓴다. 한자처럼 치기 어려운 면은 프롬프트로 돌린다.
 * - listen: 소리만 듣고 그 글을 그대로 쓴다(받아쓰기).
 */
export function StepType({
  card,
  answerSide,
  listen,
  onDone,
}: {
  card: StepCard;
  answerSide: "front" | "back";
  listen: boolean;
  onDone: Done;
}) {
  const answer = answerSide === "front" ? card.front : card.back;
  const prompt = answerSide === "front" ? card.back : card.front;
  const promptLabel = answerSide === "front" ? card.backLabel : card.frontLabel;
  const answerLabel = answerSide === "front" ? card.frontLabel : card.backLabel;
  const answerLang = answerSide === "front" ? card.frontLang : card.backLang;
  const [value, setValue] = useState("");
  const [result, setResult] = useState<{ correct: boolean; distance: number } | null>(null);
  const [override, setOverride] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const listenLang = resolveLang(answerLang, answer);
  const nextBtn = useRef<HTMLButtonElement>(null);
  // 결과가 나온 뒤에는 어디에 포커스가 있든 Enter 로 다음 (오타 인정 버튼을 누른 뒤에도)
  useEffect(() => {
    if (!result) return;
    nextBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      onDone(result.correct || override);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [result, override, onDone]);

  const play = () => { if (listenLang) speak(answer, listenLang, 0.85); };
  useEffect(() => {
    input.current?.focus();
    if (listen) play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = () => {
    if (result) return;
    const g = grade(value, answer);
    setResult({ correct: g.correct, distance: g.distance });
  };
  const correct = !!result && (result.correct || override);

  return (
    <div className="stack">
      <div className="card q-prompt">
        {listen ? (
          <>
            <div className="muted" style={{ marginBottom: 10 }}>듣고 그대로 쓰기</div>
            <button className="btn big-listen" onClick={play} aria-label="다시 듣기">🔊 다시 듣기</button>
            <button className="btn small ghost" style={{ marginTop: 6 }} onClick={() => listenLang && speak(answer, listenLang, 0.6)}>🐢 천천히</button>
          </>
        ) : (
          <>
            <div className="muted" style={{ marginBottom: 8 }}>{josa(promptLabel, "을를")} 보고 {answerLabel} 쓰기</div>
            <div className={`card-text ${sizeClass(prompt)}`} style={{ fontWeight: 700 }}>{prompt}</div>
          </>
        )}
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!result) submit(); // 결과 뒤 Enter 는 위의 키 처리에서
        }}
      >
        <input
          ref={input}
          className={`input type-input ${result ? (correct ? "is-ok" : "is-bad") : ""}`}
          value={value}
          readOnly={!!result}
          onChange={(e) => setValue(e.target.value)}
          placeholder={`${answerLabel} 입력`}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
        />
        {!result && <button className="btn primary" disabled={!value.trim()}>확인</button>}
      </form>
      {!result && (
        <button className="btn ghost small" style={{ alignSelf: "center" }} onClick={() => setResult({ correct: false, distance: Infinity })}>
          모르겠어요 (답 보기)
        </button>
      )}
      {result && (
        <div className="card stack" style={{ background: correct ? "var(--ok-soft)" : "var(--bad-soft)", gap: 8 }}>
          <b>{correct ? (result.correct ? "정답!" : "맞은 걸로 했어요") : "아쉬워요"}</b>
          {!result.correct && (
            <div className="answer-diff">
              정답:{" "}
              {diffChars(value, answer).map((c, i) => (
                <span key={i} className={c.ok || !value ? "" : "miss"}>{c.ch}</span>
              ))}
              <SpeakButton text={answer} lang={answerLang} />
            </div>
          )}
          <div className="muted" style={{ fontSize: ".85rem" }}>{card.front} — {card.back}</div>
          {card.note && <div className="muted" style={{ fontSize: ".85rem" }}>{card.note}</div>}
          <div className="row">
            {!result.correct && value.trim() && !override && (
              <button className="btn small ghost" onClick={() => setOverride(true)}>오타였어요 · 맞은 걸로</button>
            )}
            <div className="spacer" />
            <button ref={nextBtn} className="btn primary" onClick={() => onDone(correct)}>다음</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Feedback({ card, correct, onNext }: { card: StepCard; correct: boolean; onNext: () => void }) {
  return (
    <div className="card row" style={{ background: correct ? "var(--ok-soft)" : "var(--bad-soft)" }}>
      <div style={{ flex: 1 }}>
        <b>{correct ? "정답!" : "아쉬워요"}</b>
        <div className="row wrap" style={{ gap: 6 }}>
          {card.front} <SpeakButton text={card.front} lang={card.frontLang} /> — {card.back}
        </div>
        {card.note && <div className="muted" style={{ fontSize: ".85rem" }}>{card.note}</div>}
      </div>
      <button className="btn primary" onClick={onNext} autoFocus>다음</button>
    </div>
  );
}
