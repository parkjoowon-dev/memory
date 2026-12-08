"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDeck } from "@/components/DeckProvider";
import { shuffle, sizeClass } from "@/lib/client";
import SpeakButton from "@/components/SpeakButton";
import { getAutoSpeak, resolveLang, setAutoSpeak, speak, stopSpeaking } from "@/lib/speech";
import type { Card } from "@/lib/types";

const THRESHOLD = 90; // px — 이만큼 밀면 넘어간다
const FLICK = 0.6; // px/ms — 짧게 튕겨도 넘어간다

type Phase = "setup" | "playing" | "done";

export default function Swipe() {
  const { deck, progress, record } = useDeck();
  const [phase, setPhase] = useState<Phase>("setup");
  const [onlyUnknown, setOnlyUnknown] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [queue, setQueue] = useState<Card[]>([]);
  const [idx, setIdx] = useState(0);
  const [round, setRound] = useState(1);
  const [wrongThisRound, setWrongThisRound] = useState<Card[]>([]);
  const [firstTry, setFirstTry] = useState({ known: 0, total: 0 });
  const [flipped, setFlipped] = useState(false);
  const [cardKey, setCardKey] = useState(0);
  const [autoSpeak, setAuto] = useState(false);
  useEffect(() => setAuto(getAutoSpeak()), []);

  // 드래그 상태
  const [dy, setDy] = useState(0);
  const [leaving, setLeaving] = useState<"up" | "down" | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; t: number; moved: boolean } | null>(null);
  // 같은 카드에 두 번 판정하지 않게 (state 는 다음 렌더 전까지 안 바뀌므로 ref 로 막는다)
  const busy = useRef(false);

  const unknownCount = deck.cards.filter((c) => !progress.get(c.id)?.known).length;

  const start = () => {
    const cards = onlyUnknown ? deck.cards.filter((c) => !progress.get(c.id)?.known) : deck.cards;
    setQueue(shuffle(cards));
    setIdx(0);
    setRound(1);
    setWrongThisRound([]);
    setFirstTry({ known: 0, total: cards.length });
    setFlipped(false);
    setDy(0);
    setLeaving(null);
    busy.current = false;
    drag.current = null;
    setCardKey((k) => k + 1);
    setPhase("playing");
  };

  const cur = queue[idx];

  // 자동 읽기: 새 카드가 나오면 앞면, 뒤집으면 뒷면
  useEffect(() => {
    if (phase !== "playing" || !autoSpeak || !cur) return;
    const text = flipped ? (reverse ? cur.front : cur.back) : reverse ? cur.back : cur.front;
    const setting = flipped ? (reverse ? deck.frontLang : deck.backLang) : reverse ? deck.backLang : deck.frontLang;
    const l = resolveLang(setting, text);
    if (l) speak(text, l);
  }, [phase, autoSpeak, cur, cardKey, flipped, reverse, deck.frontLang, deck.backLang]);
  useEffect(() => () => stopSpeaking(), []);

  const decide = useCallback(
    (known: boolean) => {
      if (!cur || busy.current) return;
      busy.current = true;
      setLeaving(known ? "up" : "down");
      record([{ cardId: cur.id, type: "known", value: known }]);
      if (round === 1 && known) setFirstTry((f) => ({ ...f, known: f.known + 1 }));
      const nextWrong = known ? wrongThisRound : [...wrongThisRound, cur];
      // 날아가는 애니메이션 뒤에 다음 카드
      setTimeout(() => {
        busy.current = false;
        setLeaving(null);
        setDy(0);
        setFlipped(false);
        setCardKey((k) => k + 1); // 새 요소로 다시 그려 이전 카드의 뒤집기·이동 애니메이션이 이어지지 않게
        if (idx < queue.length - 1) {
          setWrongThisRound(nextWrong);
          setIdx(idx + 1);
        } else if (nextWrong.length) {
          // 몰랐던 카드만 모아 다음 라운드
          setQueue(shuffle(nextWrong));
          setWrongThisRound([]);
          setIdx(0);
          setRound((r) => r + 1);
        } else {
          setPhase("done");
        }
      }, 220);
    },
    [cur, record, round, wrongThisRound, idx, queue.length],
  );

  useEffect(() => {
    if (phase !== "playing") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp") { e.preventDefault(); decide(true); }
      else if (e.key === "ArrowDown") { e.preventDefault(); decide(false); }
      else if (e.key === " ") { e.preventDefault(); setFlipped((f) => !f); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, decide]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (busy.current || drag.current) return; // 두 번째 손가락은 무시
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = drag.current;
    if (!s || e.pointerId !== s.id) return;
    const d = e.clientY - s.y;
    if (Math.hypot(e.clientX - s.x, d) > 8) s.moved = true;
    setDy(d);
  };
  const endDrag = (e: React.PointerEvent, cancelled: boolean) => {
    const s = drag.current;
    if (!s || e.pointerId !== s.id) return;
    drag.current = null;
    const d = e.clientY - s.y;
    const v = d / Math.max(1, performance.now() - s.t);
    if (cancelled) { setDy(0); return; }
    if (!s.moved) { setDy(0); setFlipped((f) => !f); return; } // 탭 = 뒤집기
    // 세로로 충분히 밀었을 때만 판정 (옆으로 민 것은 무시)
    const vertical = Math.abs(d) > Math.abs(e.clientX - s.x);
    if (vertical && (d < -THRESHOLD || v < -FLICK)) decide(true);
    else if (vertical && (d > THRESHOLD || v > FLICK)) decide(false);
    else setDy(0);
  };

  if (deck.cards.length === 0) return <div className="card center">카드가 없어요.</div>;

  if (phase === "setup") {
    return (
      <div className="stack">
        <div className="card stack" style={{ textAlign: "center" }}>
          <div style={{ fontSize: "2.4rem" }}>↕️</div>
          <b style={{ fontSize: "1.15rem" }}>넘기며 외우기</b>
          <p className="muted" style={{ margin: 0 }}>
            카드를 보고 <b style={{ color: "var(--ok)" }}>알면 위로</b>, <b style={{ color: "var(--bad)" }}>모르면 아래로</b> 밀어요.
            <br />
            탭하면 뒷면을 볼 수 있어요. 모르는 카드는 다 알 때까지 다시 나와요.
          </p>
          <div className="row wrap" style={{ justifyContent: "center", fontSize: ".9rem" }}>
            <label className="row"><input type="checkbox" checked={onlyUnknown} onChange={(e) => setOnlyUnknown(e.target.checked)} />아직 못 외운 것만 ({unknownCount}장)</label>
            <label className="row"><input type="checkbox" checked={reverse} onChange={(e) => setReverse(e.target.checked)} />{deck.backLabel} 먼저 보기</label>
            <label className="row"><input type="checkbox" checked={autoSpeak} onChange={(e) => { setAuto(e.target.checked); setAutoSpeak(e.target.checked); }} />🔊 자동 읽기</label>
          </div>
          <button className="btn primary" onClick={start} disabled={onlyUnknown && unknownCount === 0}>
            시작 ({onlyUnknown ? unknownCount : deck.cards.length}장)
          </button>
        </div>
      </div>
    );
  }

  if (phase === "done") {
    return (
      <div className="card center">
        <div style={{ fontSize: "2.6rem" }}>🎉</div>
        <div className="stat-num">모두 외웠어요!</div>
        <p className="muted">
          처음에 바로 안 카드 {firstTry.known}/{firstTry.total}장 · {round}라운드 만에 끝
        </p>
        <div className="row" style={{ justifyContent: "center" }}>
          <button className="btn primary" onClick={() => setPhase("setup")}>다시 하기</button>
          <Link href={`/d/${deck.id}/quiz`} className="btn">❓ 퀴즈로 확인</Link>
        </div>
      </div>
    );
  }

  const front = reverse ? cur.back : cur.front;
  const back = reverse ? cur.front : cur.back;
  const ty = leaving === "up" ? -600 : leaving === "down" ? 600 : dy;
  const upOpacity = Math.min(1, Math.max(0, -ty / THRESHOLD));
  const downOpacity = Math.min(1, Math.max(0, ty / THRESHOLD));

  return (
    <div className="stack">
      <div className="row muted" style={{ fontSize: ".85rem" }}>
        <span>{round > 1 ? <span className="pill bad">복습 {round - 1}라운드</span> : <span className="pill accent">1라운드</span>}</span>
        <span>{idx + 1} / {queue.length}</span>
        <div className="spacer" />
        <span>몰라요 {wrongThisRound.length}</span>
      </div>
      <div className="progress"><div style={{ width: `${(idx / queue.length) * 100}%` }} /></div>

      <div className="swipe-area">
        <div className="swipe-hint up" style={{ opacity: 0.35 + upOpacity * 0.65 }}>↑ 알아요</div>
        <div
          key={cardKey}
          data-card={cur.id}
          className={`flip swipe-card ${flipped ? "flipped" : ""}`}
          style={{
            transform: `translateY(${ty}px) rotate(${ty / 40}deg)`,
            transition: drag.current ? "none" : "transform .22s ease-out, opacity .22s",
            opacity: leaving ? 0 : 1,
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => endDrag(e, false)}
          onPointerCancel={(e) => endDrag(e, true)}
        >
          <div className="flip-inner">
            <div className="flip-face">
              <span className="face-label">{reverse ? deck.backLabel : deck.frontLabel}</span>
              <SpeakButton className="face-speak" text={front} lang={reverse ? deck.backLang : deck.frontLang} />
              <div className={`card-text ${sizeClass(front)}`}>{front}</div>
              <div className="muted" style={{ fontSize: ".8rem", marginTop: 14 }}>탭해서 뒤집기</div>
            </div>
            <div className="flip-face flip-back">
              <span className="face-label">{reverse ? deck.frontLabel : deck.backLabel}</span>
              <SpeakButton className="face-speak" text={back} lang={reverse ? deck.frontLang : deck.backLang} />
              <div className={`card-text ${sizeClass(back)}`}>{back}</div>
              {cur.note && <div className="muted card-text" style={{ fontSize: ".9rem", marginTop: 10 }}>{cur.note}</div>}
            </div>
          </div>
          <div className="swipe-stamp ok" style={{ opacity: upOpacity }}>알아요</div>
          <div className="swipe-stamp bad" style={{ opacity: downOpacity }}>몰라요</div>
        </div>
        <div className="swipe-hint down" style={{ opacity: 0.35 + downOpacity * 0.65 }}>↓ 몰라요</div>
      </div>

      <div className="grid-2">
        <button className="btn" onClick={() => decide(false)}>↓ 몰라요</button>
        <button className="btn ok" onClick={() => decide(true)}>↑ 알아요</button>
      </div>
    </div>
  );
}
