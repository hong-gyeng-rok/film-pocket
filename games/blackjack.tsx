"use client";

import { useEffect } from "react";
import { PlayControlSlot } from "@/components/play-controls";
import { PlayingCard } from "@/components/playing-card";
import { RulesSheet } from "@/components/rules-sheet";
import {
  actBlackjack,
  createBlackjack,
  dealBlackjack,
  legalBj,
  takeInsurance,
  totals,
  type BjState,
} from "@/lib/blackjack/engine";
import { fx } from "@/lib/feedback";
import { nowMs } from "@/lib/rng";
import { writeBlob } from "@/lib/storage";
import { useLatest } from "@/lib/use-latest";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

const RULES = [
  "딜러와 붙습니다. 옆자리는 기본 전략으로 같이 앉을 수 있어요.",
  "히트, 스탠드, 처음 두 장에서 더블과 한 번 스플릿. 에이스 스플릿은 한 장만.",
  "딜러는 소프트 17에서 멈춥니다. 블랙잭은 3:2.",
  "딜러 에이스에는 베팅의 절반으로 인슈어런스. 맞으면 2:1.",
  "칩은 이 판이 끝나도 남습니다.",
];

function isBj(value: unknown): value is BjState {
  return Boolean(value && typeof value === "object" && (value as BjState).v === 1 && Array.isArray((value as BjState).seats));
}

export function BlackjackGame({ paused, onScore }: GameProps) {
  const save = useSave();
  const table = isBj(save.blobs.blackjack) ? save.blobs.blackjack : null;
  const scoreRef = useLatest(onScore);

  useEffect(() => {
    if (table) scoreRef.current(table.peak);
  }, [table, scoreRef]);

  if (!table) {
    return (
      <div className="scroll-pad">
        <h2 className="text-2xl font-black">블랙잭</h2>
        <p className="text-sm text-dim">칩 1000에서 시작합니다. 옆자리는 없어도 됩니다.</p>
        <div className="flex gap-2">
          {[0, 1, 2, 3].map((count) => (
            <button key={count} type="button" className="film-btn ghost" onClick={() => { writeBlob("blackjack", createBlackjack(count, nowMs() >>> 0)); fx("tap"); }}>
              {count === 0 ? "혼자" : `옆 ${count}`}
            </button>
          ))}
        </div>
        <RulesSheet title="규칙" lines={RULES} />
      </div>
    );
  }

  const human = table.seats[0];
  const legal = !paused && table.phase === "act" ? legalBj(table) : [];
  const dealerTotal = table.hideHole ? null : totals(table.dealer);

  return (
    <div className="scroll-pad" data-play>
      <div className="flex items-center justify-between text-sm font-bold">
        <span>{human.chips}칩</span>
        <span>최고 {table.peak}</span>
      </div>
      <p className="panel p-3 text-sm font-bold">{table.message}</p>
      <div className="panel p-3">
        <p className="text-sm font-black">딜러{dealerTotal ? ` · ${dealerTotal.bust ? "버스트" : dealerTotal.total}` : ""}</p>
        <div className="mt-2 flex justify-center gap-2">
          {table.dealer.map((card, index) => (
            <PlayingCard key={`${card.r}-${card.s}-${index}`} card={card} hidden={table.hideHole && index === 1} />
          ))}
        </div>
      </div>
      {table.seats.slice(1).map((seat) => (
        <div key={seat.id} className="panel p-2">
          <p className="text-sm font-black">{seat.name} · {seat.chips}칩</p>
          {seat.hands.map((item, index) => (
            <div key={index} className="mt-1 flex gap-1">
              {item.cards.map((card, cardIndex) => <PlayingCard key={cardIndex} card={card} />)}
              <span className="self-center text-xs">{totals(item.cards).total}</span>
            </div>
          ))}
        </div>
      ))}
      <div className="panel p-3">
        <p className="text-sm font-black">나 · {human.chips}칩</p>
        {human.hands.map((item, index) => (
          <div key={index} className={`mt-2 flex gap-1 ${index === human.focus && table.phase === "act" ? "gb-blink" : ""}`}>
            {item.cards.map((card, cardIndex) => <PlayingCard key={cardIndex} card={card} />)}
            <span className="self-center text-xs font-bold">{totals(item.cards).bust ? "버스트" : totals(item.cards).total}{item.bet ? ` · ${item.bet}` : ""}</span>
          </div>
        ))}
      </div>
      <PlayControlSlot>
      <div className="hand-actions">
        {table.phase === "bet" || table.phase === "done" ? (
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              {[10, 50, 100].map((bet) => (
                <button key={bet} type="button" className={table.bet === bet ? "film-btn" : "film-btn ghost"} onClick={() => writeBlob("blackjack", { ...table, bet })}>
                  {bet}
                </button>
              ))}
            </div>
            <button type="button" className="film-btn" disabled={paused || human.chips < 10} onClick={() => { writeBlob("blackjack", dealBlackjack(table, table.bet)); fx("tap"); }}>
              딜
            </button>
          </div>
        ) : null}
        {table.phase === "insurance" && !paused ? (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="film-btn" onClick={() => { writeBlob("blackjack", takeInsurance(table, true)); fx("tap"); }}>인슈어런스</button>
            <button type="button" className="film-btn ghost" onClick={() => { writeBlob("blackjack", takeInsurance(table, false)); fx("tap"); }}>거절</button>
          </div>
        ) : null}
        {legal.length ? (
          <div className="grid grid-cols-2 gap-2">
            {legal.includes("hit") ? <button type="button" className="film-btn" onClick={() => act("hit")}>히트</button> : null}
            {legal.includes("stand") ? <button type="button" className="film-btn ghost" onClick={() => act("stand")}>스탠드</button> : null}
            {legal.includes("double") ? <button type="button" className="film-btn ghost" onClick={() => act("double")}>더블</button> : null}
            {legal.includes("split") ? <button type="button" className="film-btn ghost" onClick={() => act("split")}>스플릿</button> : null}
          </div>
        ) : null}
        {table.phase === "over" ? <button type="button" className="film-btn" onClick={() => writeBlob("blackjack", createBlackjack(table.mates, nowMs() >>> 0))}>칩 다시</button> : null}
      </div>
      </PlayControlSlot>
      <RulesSheet title="규칙" lines={RULES} />
    </div>
  );

  function act(action: "hit" | "stand" | "double" | "split") {
    if (!table) return;
    writeBlob("blackjack", actBlackjack(table, action));
    fx(action === "stand" ? "tap" : "hit");
  }
}
