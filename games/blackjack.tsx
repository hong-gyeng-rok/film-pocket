"use client";

import { useEffect } from "react";
import { PlayControlSlot } from "@/components/play-controls";
import { PlayingCard } from "@/components/playing-card";
import { RulesSheet } from "@/components/rules-sheet";
import {
  actBlackjack,
  createBlackjack,
  dealBlackjack,
  isBlackjack,
  legalBj,
  takeInsurance,
  totals,
  type BjCard,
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

const BETS = [10, 25, 50, 100] as const;

function isBj(value: unknown): value is BjState {
  return Boolean(value && typeof value === "object" && (value as BjState).v === 1 && Array.isArray((value as BjState).seats));
}

function handStatus(cards: BjCard[]) {
  if (isBlackjack(cards)) return "블랙잭!";
  const t = totals(cards);
  if (t.bust) return `버스트 (${t.total})`;
  if (t.soft) return `소프트 ${t.total}`;
  return `${t.total}`;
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
        <div className="flex flex-wrap gap-2">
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
  const upcard = table.dealer[0];
  const dealerStatus =
    table.dealer.length === 0
      ? ""
      : table.hideHole && upcard
        ? `공개 ${upcard.r === 14 ? "A" : Math.min(10, upcard.r)}+?`
        : handStatus(table.dealer);
  const effectiveBet = Math.min(human.chips, Math.max(10, table.bet));

  return (
    <div className="scroll-pad" data-play>
      <div className="flex items-center justify-between text-xs font-bold">
        <span>{human.chips.toLocaleString("ko-KR")}칩</span>
        <span>슈 {table.shoe.length}장</span>
        <span>최고 {table.peak.toLocaleString("ko-KR")}</span>
      </div>
      <p className="panel p-3 text-sm font-bold">{table.message}</p>

      <div className="panel p-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-black">딜러</p>
          {dealerStatus ? <span className="text-xs font-black text-ember">{dealerStatus}</span> : null}
        </div>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {table.dealer.map((card, index) => (
            <PlayingCard key={`${card.r}-${card.s}-${index}`} card={card} hidden={table.hideHole && index === 1} />
          ))}
          {table.dealer.length === 0 ? <span className="py-4 text-xs text-dim">베팅을 고르고 딜을 누르세요</span> : null}
        </div>
      </div>

      {table.seats.slice(1).map((seat) => (
        <div key={seat.id} className="panel p-2">
          <p className="text-xs font-black">{seat.name} · {seat.chips.toLocaleString("ko-KR")}칩</p>
          {seat.hands.map((item, index) => (
            <div key={index} className="mt-1 flex flex-wrap items-center gap-1">
              {item.cards.map((card, cardIndex) => <PlayingCard key={cardIndex} card={card} />)}
              <span className="ml-1 text-xs font-bold">{handStatus(item.cards)}</span>
            </div>
          ))}
        </div>
      ))}

      <div className="panel p-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-black">나 · {human.chips.toLocaleString("ko-KR")}칩</p>
          {human.insurance > 0 ? <span className="text-xs font-bold text-dim">보험 {human.insurance}</span> : null}
        </div>
        {human.hands.map((item, index) => {
          const active = index === human.focus && table.phase === "act";
          return (
            <div
              key={index}
              className="mt-2 flex flex-wrap items-center gap-1.5 p-1.5"
              style={active ? { border: "3px solid var(--dmg-ink)", background: "var(--dmg-soft)" } : undefined}
            >
              {item.cards.map((card, cardIndex) => <PlayingCard key={cardIndex} card={card} />)}
              <div className="ml-1 flex flex-col text-xs font-black">
                <span>{handStatus(item.cards)}</span>
                {item.bet ? (
                  <span className="text-[11px] font-bold text-dim">
                    베팅 {item.bet}{item.doubled ? " · 더블" : ""}
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <PlayControlSlot>
        <div className="hand-actions">
          {table.phase === "bet" || table.phase === "done" ? (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-5 gap-1">
                {BETS.map((bet) => (
                  <button
                    key={bet}
                    type="button"
                    className={effectiveBet === bet ? "film-btn px-1 text-xs" : "film-btn ghost px-1 text-xs"}
                    disabled={human.chips < bet}
                    onClick={() => {
                      writeBlob("blackjack", { ...table, bet });
                      fx("tap");
                    }}
                  >
                    {bet}
                  </button>
                ))}
                <button
                  type="button"
                  className={effectiveBet === human.chips && !BETS.includes(human.chips as (typeof BETS)[number]) ? "film-btn px-1 text-xs" : "film-btn ghost px-1 text-xs"}
                  disabled={human.chips < 10}
                  onClick={() => {
                    writeBlob("blackjack", { ...table, bet: human.chips });
                    fx("tap");
                  }}
                >
                  올인
                </button>
              </div>
              <button
                type="button"
                className="film-btn"
                disabled={paused || human.chips < 10}
                onClick={() => {
                  const next = dealBlackjack(table, effectiveBet);
                  writeBlob("blackjack", next);
                  if (next.phase === "done" && next.seats[0].chips > human.chips) fx("win");
                  else if (next.phase === "done" && next.seats[0].chips < human.chips) fx("fail");
                  else fx("tap");
                }}
              >
                딜 ({effectiveBet}칩)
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
          {table.phase === "over" ? (
            <button type="button" className="film-btn" onClick={() => { writeBlob("blackjack", createBlackjack(table.mates, nowMs() >>> 0)); fx("win"); }}>
              칩 다시
            </button>
          ) : null}
        </div>
      </PlayControlSlot>
      <RulesSheet title="규칙" lines={RULES} />
    </div>
  );

  function act(action: "hit" | "stand" | "double" | "split") {
    if (!table) return;
    const beforeChips = table.seats[0].chips + table.seats[0].hands.reduce((s, h) => s + h.bet, 0);
    const next = actBlackjack(table, action);
    writeBlob("blackjack", next);
    if (next.phase === "done" || next.phase === "over") {
      const afterChips = next.seats[0].chips;
      fx(afterChips > beforeChips ? "win" : afterChips < beforeChips ? "fail" : "tap");
    } else {
      fx(action === "stand" ? "tap" : "hit");
    }
  }
}
