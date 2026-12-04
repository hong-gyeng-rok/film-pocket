"use client";

import { useEffect, useState } from "react";
import { PlayControlSlot } from "@/components/play-controls";
import { PixelIcon } from "@/components/pixel-icon";
import { RulesSheet } from "@/components/rules-sheet";
import { fx } from "@/lib/feedback";
import {
  AI_CAST,
  applyAction,
  bestHand,
  cardName,
  chooseAction,
  continueHand,
  continueRunout,
  createMatch,
  handTitle,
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

const RULES = [
  "내 카드 2장과 바닥 카드 5장 중 가장 강한 5장으로 겨룹니다.",
  "족보(강한 순): 스트레이트 플러시 > 포카드 > 풀하우스 > 플러시 > 스트레이트 > 트리플 > 투페어 > 원페어 > 하이카드.",
  "블라인드 10/20 노리밋 홀덤. 칩이 0이 되면 다시 받아 앉을 수 있습니다.",
];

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

function myHandBadge(hole: [Card, Card] | null, board: Card[]) {
  if (!hole) return "";
  if (board.length >= 3) {
    return handTitle(bestHand([...hole, ...board]));
  }
  if (hole[0].r === hole[1].r) return `포켓 ${RANKS[hole[0].r]} 페어`;
  if (hole[0].s === hole[1].s) return "수티드";
  if (Math.abs(hole[0].r - hole[1].r) === 1) return "커넥터";
  return "";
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
    }, 620);
    return () => window.clearTimeout(timer);
  }, [table, paused]);

  useEffect(() => {
    if (!table || paused || !table.runout || table.phase !== "bet") return;
    const timer = window.setTimeout(() => {
      writeBlob("poker", continueRunout(table));
      fx("score");
    }, 680);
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
        <RulesSheet title="족보·규칙" lines={RULES} />
      </div>
    );
  }

  const human = table.seats[0];
  const mine = table.toAct === 0 && table.phase === "bet";
  const bounds = mine ? raiseBounds(table, 0) : null;
  const owe = Math.max(0, table.currentBet - human.streetBet);
  const clampedRaise = bounds ? Math.min(bounds.maxTo, Math.max(bounds.minTo, raiseTo)) : raiseTo;
  const handBadge = myHandBadge(human.hole, table.board);

  return (
    <div className="scroll-pad" data-play>
      <div className="flex items-center justify-between gap-2 text-sm font-bold">
        <span>핸드 {table.handNo} · {streetLabel(table.street)}</span>
        <span className="panel px-2 py-0.5 font-black">팟 {table.pot.toLocaleString("ko-KR")}</span>
      </div>
      <p className="panel p-2.5 text-sm font-bold">{table.message}</p>

      {/* 5-card community board with empty dashed slots */}
      <div className="panel p-2.5">
        <p className="mb-1.5 text-center text-[11px] font-bold text-dim">커뮤니티 보드 ({table.board.length}/5)</p>
        <div className="flex justify-center gap-1.5">
          {Array.from({ length: 5 }, (_, index) => {
            const card = table.board[index];
            return card ? (
              <CardFace key={`${card.r}-${card.s}-${index}`} card={card} />
            ) : (
              <span
                key={index}
                className="inline-flex h-[64px] w-[46px] flex-none items-center justify-center border-2 border-dashed border-line text-xs font-bold text-dim"
                aria-hidden
              >
                ·
              </span>
            );
          })}
        </div>
      </div>

      {/* Opponent seats */}
      <div className="flex flex-col gap-2">
        {table.seats.slice(1).map((seat) => {
          const isTurn = table.toAct === seat.id && table.phase === "bet";
          const wonAward = table.awards.some((a) => a.seat === seat.id);
          return (
            <div
              key={seat.id}
              className="panel flex items-center justify-between gap-2 p-2"
              style={{
                opacity: seat.folded ? 0.55 : 1,
                boxShadow: wonAward || isTurn ? "inset 0 0 0 3px var(--dmg-ink)" : undefined,
              }}
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-black">
                  {seat.name}
                  {table.button === seat.id ? " [D]" : ""}
                  {isTurn ? " · 생각 중" : ""}
                </p>
                <p className="text-xs font-bold text-dim">
                  {seat.folded ? "폴드" : seat.allIn ? "올인" : `${seat.stack.toLocaleString("ko-KR")}칩`}
                  {seat.streetBet ? ` · 베팅 ${seat.streetBet}` : ""}
                </p>
              </div>
              <span className="flex gap-1">
                <CardFace card={seat.hole?.[0]} hidden={!table.revealed || seat.folded} />
                <CardFace card={seat.hole?.[1]} hidden={!table.revealed || seat.folded} />
              </span>
            </div>
          );
        })}
      </div>

      {/* Player seat with live hand rank */}
      <div
        className="panel p-3"
        style={mine ? { boxShadow: "inset 0 0 0 3px var(--dmg-ink)" } : undefined}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-black">
            나 · {human.stack.toLocaleString("ko-KR")}칩{table.button === 0 ? " [D]" : ""}
            {human.streetBet ? ` · 베팅 ${human.streetBet}` : ""}
          </p>
          {handBadge ? (
            <span className="border-2 border-accent px-1.5 py-0.5 text-xs font-black" style={{ background: "var(--dmg-ink)", color: "var(--dmg-lcd)" }}>
              {handBadge}
            </span>
          ) : null}
        </div>
        <div className="mt-2 flex justify-center gap-2">
          <CardFace card={human.hole?.[0]} />
          <CardFace card={human.hole?.[1]} />
        </div>
      </div>

      {table.awards.length ? (
        <ul className="panel flex flex-col gap-1 p-2.5 text-sm font-bold">
          {table.awards.map((award) => (
            <li key={award.seat}>
              ★ {table.seats[award.seat].name} +{award.amount.toLocaleString("ko-KR")}칩 ({award.hand})
            </li>
          ))}
        </ul>
      ) : null}

      {table.runout ? <p className="text-center text-sm font-bold">카드를 열고 있어요...</p> : null}
      <p className="text-xs text-dim">{table.log.slice(0, 4).join(" · ")}</p>
      <RulesSheet title="족보·규칙" lines={RULES} />

      <PlayControlSlot>
        <div className="hand-actions">
          {mine && bounds && !paused ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="film-btn ghost" onClick={() => act(table, { type: "fold" })}>폴드</button>
                <button type="button" className="film-btn" onClick={() => act(table, owe > 0 ? { type: "call" } : { type: "check" })}>
                  {owe > 0 ? `콜 ${Math.min(owe, human.stack)}` : "체크"}
                </button>
              </div>
              {bounds.maxTo >= bounds.minTo && human.stack > owe ? (
                <>
                  <div className="grid grid-cols-4 gap-1">
                    <button type="button" className="keycap text-xs" onClick={() => act(table, { type: "raise", to: bounds.minTo })}>민</button>
                    <button type="button" className="keycap text-xs" onClick={() => act(table, { type: "raise", to: bounds.half })}>하프</button>
                    <button type="button" className="keycap text-xs" onClick={() => act(table, { type: "raise", to: bounds.pot })}>팟</button>
                    <button type="button" className="keycap text-xs" onClick={() => act(table, { type: "raise", to: bounds.maxTo })}>올인</button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      aria-label="레이즈 금액"
                      className="min-w-0 flex-1"
                      type="range"
                      min={bounds.minTo}
                      max={bounds.maxTo}
                      step={10}
                      value={clampedRaise}
                      onChange={(event) => setRaiseTo(Number(event.target.value))}
                    />
                    <button type="button" className="film-btn shrink-0 text-xs" onClick={() => act(table, { type: "raise", to: clampedRaise })}>
                      레이즈 {clampedRaise}
                    </button>
                  </div>
                </>
              ) : null}
            </>
          ) : null}
          {table.phase === "showdown" || table.phase === "between" ? (
            <button type="button" className="film-btn" onClick={() => { writeBlob("poker", continueHand(table, nowMs() >>> 0)); fx("tap"); }}>
              다음 핸드
            </button>
          ) : null}
          {table.phase === "over" ? (
            <button type="button" className="film-btn" onClick={() => { writeBlob("poker", rebuy(table, nowMs() >>> 0)); fx("win"); }}>
              칩을 다시 받고 앉기
            </button>
          ) : null}
        </div>
      </PlayControlSlot>
    </div>
  );
}

function act(table: PokerState, action: Parameters<typeof applyAction>[1]) {
  const next = applyAction(table, action);
  writeBlob("poker", next);
  if (next.phase === "showdown") {
    const humanWon = next.awards.some((a) => a.seat === 0);
    fx(humanWon ? "win" : "fail");
  } else {
    fx(action.type === "fold" ? "fail" : action.type === "raise" ? "score" : "tap");
  }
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
