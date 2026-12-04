"use client";

import { useEffect, useState } from "react";
import { PlayControlSlot } from "@/components/play-controls";
import { PlayingCard } from "@/components/playing-card";
import { RulesSheet } from "@/components/rules-sheet";
import { fx } from "@/lib/feedback";
import {
  aiOne,
  attackValue,
  callOne,
  canPlay,
  chooseSuit,
  createOne,
  drawOne,
  missOne,
  playOne,
  topCard,
  type OneState,
} from "@/lib/onecard/engine";
import { nowMs } from "@/lib/rng";
import { writeBlob } from "@/lib/storage";
import { useLatest } from "@/lib/use-latest";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

const RULES = [
  "2는 2장, 다른 에이스는 3장, 스페이드 에이스는 5장, 조커는 7장 공격입니다.",
  "공격 카드는 쌓을 수 있습니다. 같거나 더 센 공격 카드로는 막을 수도 있습니다.",
  "J는 다음 사람을 건너뛰고, Q는 순서를 뒤집습니다. 두 명일 때 Q도 건너뛰기입니다.",
  "K는 한 번 더, 7은 무늬를 바꿉니다.",
  "한 장 남으면 원카드 버튼을 누르세요. 넘기면 2장을 받습니다.",
];

const SUIT_NAME = ["스페이드", "하트", "다이아", "클럽"];

function isOne(value: unknown): value is OneState {
  return Boolean(value && typeof value === "object" && (value as OneState).v === 1 && Array.isArray((value as OneState).seats));
}

export function OneCardGame({ paused, onScore }: GameProps) {
  const save = useSave();
  const table = isOne(save.blobs.onecard) ? save.blobs.onecard : null;
  const scoreRef = useLatest(onScore);
  const [opponents, setOpponents] = useState(1);

  useEffect(() => {
    if (!table || table.winner !== 0) return;
    scoreRef.current(table.seats.slice(1).reduce((sum, seat) => sum + seat.hand.length, 1));
  }, [table, scoreRef]);

  useEffect(() => {
    if (!table || paused || table.winner != null || table.turn === 0 || table.phase === "done") return;
    const timer = window.setTimeout(() => {
      writeBlob("onecard", aiOne(table));
      fx("tap");
    }, 160);
    return () => window.clearTimeout(timer);
  }, [table, paused]);

  if (!table) {
    return (
      <div className="scroll-pad">
        <h2 className="text-2xl font-black">원카드</h2>
        <p className="text-sm text-dim">조커 두 장을 넣은 집 규칙. 한 손으로 카드를 냅니다.</p>
        <div className="flex gap-2">
          {[1, 2, 3].map((count) => (
            <button key={count} type="button" className={opponents === count ? "film-btn" : "film-btn ghost"} onClick={() => setOpponents(count)}>
              상대 {count}
            </button>
          ))}
        </div>
        <button type="button" className="film-btn" onClick={() => { writeBlob("onecard", createOne(opponents, nowMs() >>> 0)); fx("tap"); }}>
          딜
        </button>
        <RulesSheet title="규칙" lines={RULES} />
      </div>
    );
  }

  const top = topCard(table);
  const human = table.seats[0];
  const myTurn = table.turn === 0 && !paused && table.winner == null;

  return (
    <div className="scroll-pad" data-play>
      <div className="flex flex-wrap gap-2 text-sm font-bold">
        {table.seats.map((seat) => (
          <span key={seat.id} className="panel px-2 py-1">
            {seat.name} {seat.hand.length}장{seat.called ? " · 원카드" : ""}{table.turn === seat.id ? " · 차례" : ""}
          </span>
        ))}
      </div>
      <p className="panel p-3 text-sm font-bold">
        {table.message}
        {table.pending > 0 ? ` · 공격 ${table.pending}장` : ""}
        {table.leadSuit != null ? ` · ${SUIT_NAME[table.leadSuit]}` : ""}
      </p>
      <div className="flex justify-center">{top ? <PlayingCard card={top} /> : null}</div>
      <div className="flex gap-1 overflow-x-auto pb-1">
        {human.hand.map((card, index) => {
          const playable = myTurn && (table.phase === "play" || table.phase === "attack-choice") && canPlay(card, table) && (table.pending <= 0 || attackValue(card) > 0);
          return (
            <button
              key={`${card.r}-${card.s}-${card.joker ? "j" : "n"}-${index}`}
              type="button"
              data-testid="play-card"
              disabled={!playable}
              onClick={() => {
                writeBlob("onecard", playOne(table, index));
                fx("tap");
              }}
            >
              <PlayingCard card={card} dim={!playable} />
            </button>
          );
        })}
      </div>
      <PlayControlSlot>
      <div className="hand-actions">
        {table.phase === "attack-choice" && myTurn ? (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="film-btn" onClick={() => { writeBlob("onecard", playOne(table, table.choice ?? 0, "stack")); fx("hit"); }}>쌓기</button>
            <button type="button" className="film-btn ghost" onClick={() => { writeBlob("onecard", playOne(table, table.choice ?? 0, "defend")); fx("tap"); }}>방어</button>
          </div>
        ) : null}
        {table.phase === "suit" && myTurn ? (
          <div className="grid grid-cols-2 gap-2">
            {SUIT_NAME.map((name, suit) => (
              <button key={name} type="button" className="film-btn ghost" onClick={() => { writeBlob("onecard", chooseSuit(table, suit)); fx("tap"); }}>{name}</button>
            ))}
          </div>
        ) : null}
        {table.phase === "one-call" && myTurn ? (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="film-btn" onClick={() => { writeBlob("onecard", callOne(table)); fx("win"); }}>원카드</button>
            <button type="button" className="film-btn ghost" onClick={() => { writeBlob("onecard", missOne(table)); fx("fail"); }}>그냥 넘김</button>
          </div>
        ) : null}
        {myTurn && table.phase === "play" ? (
          <button type="button" className="film-btn ghost" onClick={() => { writeBlob("onecard", drawOne(table)); fx("tap"); }}>
            {table.pending > 0 ? `${table.pending}장 받기` : "드로우"}
          </button>
        ) : null}
        {table.winner != null ? (
          <button type="button" className="film-btn" onClick={() => { writeBlob("onecard", createOne(table.opponents, nowMs() >>> 0)); fx("tap"); }}>
            다음 판
          </button>
        ) : null}
      </div>
      </PlayControlSlot>
      <RulesSheet title="규칙" lines={RULES} />
    </div>
  );
}
