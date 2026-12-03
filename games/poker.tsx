"use client";

import { useEffect, useState } from "react";
import { PixelIcon } from "@/components/pixel-icon";
import { fx } from "@/lib/feedback";
import {
  AI_CAST,
  applyAction,
  cardName,
  chooseAction,
  continueHand,
  continueRunout,
  createMatch,
  heldChips,
  raiseBounds,
  rebuy,
  type Card,
  type Difficulty,
  type PokerState,
} from "@/lib/poker/engine";
import { nowMs } from "@/lib/rng";
import { writeBlob } from "@/lib/storage";
import { useLatest } from "@/lib/use-latest";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

const SUITS = [
  ["...11...", "..1111..", ".111111.", "11111111", "11111111", ".111111.", "..1111..", "...11..."],
  ["...11...", "..1..1..", ".1....1.", "1......1", "1......1", ".1....1.", "..1..1..", "...11..."],
  ["...22...", "..2222..", ".222222.", "..2222..", "..2222..", ".222222.", "..2222..", "...22..."],
  ["..1..1..", ".11..11.", "11111111", ".111111.", "..1111..", "...11...", "..1..1..", ".11..11."],
];
const RANKS = ["", "", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];

function isTable(value: unknown): value is PokerState {
  return Boolean(value && typeof value === "object" && (value as PokerState).v === 1 && Array.isArray((value as PokerState).seats));
}

export function PokerGame({ paused, onScore, onProgress }: GameProps) {
  const save = useSave();
  const table = isTable(save.blobs.poker) ? save.blobs.poker : null;
  const scoreRef = useLatest(onScore);
  const progressRef = useLatest(onProgress);
  const [opponents, setOpponents] = useState(1);
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [raiseTo, setRaiseTo] = useState(40);

  useEffect(() => {
    if (!table) return;
    const seat = table.seats[0];
    progressRef.current(`${seat.stack.toLocaleString("ko-KR")}칩`);
    scoreRef.current(heldChips(table.phase, seat.stack, seat.committed));
  }, [table, scoreRef, progressRef]);

  useEffect(() => {
    if (!table || paused || table.phase !== "bet" || table.toAct == null || table.seats[table.toAct].human) return;
    const timer = window.setTimeout(() => {
      const next = applyAction(table, chooseAction(table, Math.random));
      writeBlob("poker", next);
      fx(next.phase === "showdown" ? "win" : "tap");
    }, 680);
    return () => window.clearTimeout(timer);
  }, [table, paused]);

  useEffect(() => {
    if (!table || paused || !table.runout || table.phase !== "bet") return;
    const timer = window.setTimeout(() => {
      writeBlob("poker", continueRunout(table));
      fx("score");
    }, 720);
    return () => window.clearTimeout(timer);
  }, [table, paused]);

  if (!table) {
    return (
      <div className="scroll-pad">
        <p className="text-xs font-bold tracking-[0.14em]">노리밋 홀덤</p>
        <h2 className="text-2xl font-black">테이블에 앉기</h2>
        <p className="text-sm text-dim">칩 1000, 블라인드 10/20. 상대는 이 폰 안에서만 생각해요.</p>
        <div className="flex gap-2">
          {[1, 2, 3].map((count) => (
            <button key={count} type="button" className={opponents === count ? "film-btn" : "film-btn ghost"} onClick={() => setOpponents(count)}>
              상대 {count}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" className={difficulty === "easy" ? "film-btn" : "film-btn ghost"} onClick={() => setDifficulty("easy")}>쉬움</button>
          <button type="button" className={difficulty === "normal" ? "film-btn" : "film-btn ghost"} onClick={() => setDifficulty("normal")}>보통</button>
        </div>
        <ul className="flex flex-col gap-2">
          {AI_CAST.slice(0, opponents).map((ai) => (
            <li key={ai.name} className="panel p-3 text-sm">
              <b>{ai.name}</b>
              <span className="mt-1 block text-dim">{ai.blurb}</span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="film-btn"
          onClick={() => {
            writeBlob("poker", createMatch(opponents, difficulty, nowMs() >>> 0));
            fx("tap");
          }}
        >
          딜
        </button>
      </div>
    );
  }

  const human = table.seats[0];
  const mine = table.toAct === 0 && table.phase === "bet";
  const bounds = mine ? raiseBounds(table, 0) : null;
  const owe = Math.max(0, table.currentBet - human.streetBet);

  return (
    <div className="scroll-pad">
      <style>{`
        .pk-card { display:inline-flex; width:46px; height:64px; flex-direction:column; align-items:center; justify-content:space-between; border:3px solid var(--dmg-ink); background:var(--dmg-lcd); padding:3px 0; }
        .pk-card.back { background:var(--dmg-mid); box-shadow:inset 0 0 0 4px var(--dmg-ink); }
        .pk-card b { font-size:13px; line-height:1; }
        .turn-live { animation: gb-blink 0.9s steps(1) infinite; }
      `}</style>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold">핸드 {table.handNo} · {streetLabel(table.street)}</p>
        <p className="text-sm">팟 {table.pot}</p>
      </div>
      <p className="panel p-3 text-sm font-bold">{table.message}</p>
      <div className="flex min-h-16 justify-center gap-1">
        {table.board.map((card, index) => <CardFace key={`${card.r}-${card.s}-${index}`} card={card} />)}
        {table.board.length === 0 ? <span className="text-sm text-dim">커뮤니티 카드 전</span> : null}
      </div>
      <div className="flex flex-col gap-2">
        {table.seats.slice(1).map((seat) => (
          <div key={seat.id} className={`panel flex items-center justify-between gap-2 p-2 ${table.toAct === seat.id ? "turn-live" : ""}`}>
            <div>
              <p className="text-sm font-black">{seat.name}{table.button === seat.id ? " · 버튼" : ""}</p>
              <p className="text-xs text-dim">{seat.folded ? "폴드" : seat.allIn ? "올인" : `${seat.stack}칩`}{seat.streetBet ? ` · 베팅 ${seat.streetBet}` : ""}</p>
            </div>
            <span className="flex gap-1">
              <CardFace card={seat.hole?.[0]} hidden={!table.revealed || seat.folded} />
              <CardFace card={seat.hole?.[1]} hidden={!table.revealed || seat.folded} />
            </span>
          </div>
        ))}
      </div>
      <div className={`panel p-3 ${mine ? "turn-live" : ""}`}>
        <p className="text-sm font-black">나 · {human.stack}칩{table.button === 0 ? " · 버튼" : ""}</p>
        <div className="mt-2 flex justify-center gap-2">
          <CardFace card={human.hole?.[0]} />
          <CardFace card={human.hole?.[1]} />
        </div>
      </div>
      {table.awards.length ? (
        <ul className="text-sm">
          {table.awards.map((award) => (
            <li key={award.seat}>{table.seats[award.seat].name} +{award.amount} {award.hand}</li>
          ))}
        </ul>
      ) : null}
      {mine && bounds && !paused ? (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="film-btn ghost" onClick={() => act(table, { type: "fold" })}>폴드</button>
            <button type="button" className="film-btn" onClick={() => act(table, owe > 0 ? { type: "call" } : { type: "check" })}>
              {owe > 0 ? `콜 ${Math.min(owe, human.stack)}` : "체크"}
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1">
            <button type="button" className="keycap" onClick={() => act(table, { type: "raise", to: bounds.minTo })}>민</button>
            <button type="button" className="keycap" onClick={() => act(table, { type: "raise", to: bounds.half })}>하프</button>
            <button type="button" className="keycap" onClick={() => act(table, { type: "raise", to: bounds.pot })}>팟</button>
            <button type="button" className="keycap" onClick={() => act(table, { type: "raise", to: bounds.maxTo })}>올인</button>
          </div>
          <label className="text-xs font-bold">
            레이즈 {raiseTo}
            <input
              className="mt-1 w-full"
              type="range"
              min={bounds.minTo}
              max={bounds.maxTo}
              step={10}
              value={Math.min(bounds.maxTo, Math.max(bounds.minTo, raiseTo))}
              onChange={(event) => setRaiseTo(Number(event.target.value))}
            />
          </label>
          <button type="button" className="film-btn" onClick={() => act(table, { type: "raise", to: raiseTo })}>그 금액으로</button>
        </div>
      ) : null}
      {table.runout ? <p className="text-center text-sm">카드를 열고 있어요</p> : null}
      {table.phase === "showdown" || table.phase === "between" ? (
        <button type="button" className="film-btn" onClick={() => { writeBlob("poker", continueHand(table, nowMs() >>> 0)); fx("tap"); }}>다음 핸드</button>
      ) : null}
      {table.phase === "over" ? (
        <button type="button" className="film-btn" onClick={() => { writeBlob("poker", rebuy(table, nowMs() >>> 0)); fx("win"); }}>칩을 다시 받고 앉기</button>
      ) : null}
      <p className="text-xs text-dim">{table.log.slice(0, 4).join(" · ")}</p>
    </div>
  );
}

function act(table: PokerState, action: Parameters<typeof applyAction>[1]) {
  const next = applyAction(table, action);
  writeBlob("poker", next);
  fx(action.type === "fold" ? "fail" : action.type === "raise" ? "score" : "tap");
}

function CardFace({ card, hidden = false }: { card?: Card | null; hidden?: boolean }) {
  if (!card || hidden) return <span className="pk-card back" aria-hidden />;
  return (
    <span className="pk-card" aria-label={cardName(card)}>
      <b>{RANKS[card.r]}</b>
      <PixelIcon rows={SUITS[card.s]} scale={2} />
    </span>
  );
}

function streetLabel(street: PokerState["street"]) {
  if (street === "flop") return "플랍";
  if (street === "turn") return "턴";
  if (street === "river") return "리버";
  return "프리플랍";
}
