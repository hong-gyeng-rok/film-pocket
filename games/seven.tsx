"use client";

import { useEffect, useState } from "react";
import { PlayControlSlot } from "@/components/play-controls";
import { PlayingCard } from "@/components/playing-card";
import { RulesSheet } from "@/components/rules-sheet";
import { fx } from "@/lib/feedback";
import { nowMs } from "@/lib/rng";
import {
  aiStud,
  applyStud,
  cardLabel,
  createStud,
  discardStud,
  halfRaise,
  legalStud,
  nextStud,
  openStud,
  rebuyStud,
  type StudState,
} from "@/lib/seven/engine";
import { writeBlob } from "@/lib/storage";
import { useLatest } from "@/lib/use-latest";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

const RULES = [
  "모두 앤티 10. 각자 뒷면 4장을 받고 한 장을 버립니다.",
  "남은 세 장 중 한 장을 오픈한 뒤 베팅합니다.",
  "그 다음 세 장은 오픈, 일곱 번째 장만 뒷면입니다. 장마다 베팅합니다.",
  "삿기는 최소 단위(10)로 열거나 올립니다. 하프는 팟과 콜 금액의 절반을 더 겁니다.",
  "체크, 콜, 다이. 쇼다운은 일곱 장 중 가장 좋은 다섯 장입니다.",
];

function isStud(value: unknown): value is StudState {
  return Boolean(value && typeof value === "object" && (value as StudState).v === 1 && Array.isArray((value as StudState).seats));
}

export function SevenGame({ paused, onScore }: GameProps) {
  const save = useSave();
  const table = isStud(save.blobs.seven) ? save.blobs.seven : null;
  const scoreRef = useLatest(onScore);
  const [opponents, setOpponents] = useState(1);

  useEffect(() => {
    if (!table) return;
    scoreRef.current(table.peak);
  }, [table, scoreRef]);

  useEffect(() => {
    if (!table || paused || table.phase !== "bet" || table.toAct == null || table.seats[table.toAct].human) return;
    const timer = window.setTimeout(() => {
      writeBlob("seven", aiStud(table, Math.random));
      fx("tap");
    }, 280);
    return () => window.clearTimeout(timer);
  }, [table, paused]);

  if (!table) {
    return (
      <div className="scroll-pad">
        <h2 className="text-2xl font-black">세븐포커</h2>
        <p className="text-sm text-dim">칩 1000, 앤티 10. 상대는 이 폰 안에서만 생각해요.</p>
        <div className="flex gap-2">
          {[1, 2, 3].map((count) => (
            <button key={count} type="button" className={opponents === count ? "film-btn" : "film-btn ghost"} onClick={() => setOpponents(count)}>
              상대 {count}
            </button>
          ))}
        </div>
        <button type="button" className="film-btn" onClick={() => { writeBlob("seven", createStud(opponents, nowMs() >>> 0)); fx("tap"); }}>
          딜
        </button>
        <RulesSheet title="규칙" lines={RULES} />
      </div>
    );
  }

  const human = table.seats[0];
  const mine = table.toAct === 0 && table.phase === "bet" && !paused;
  const legal = mine ? legalStud(table, 0) : [];

  return (
    <div className="scroll-pad" data-play>
      <div className="flex items-center justify-between text-sm font-bold">
        <span>핸드 {table.handNo}</span>
        <span>팟 {table.pot}</span>
        <span>{human.stack}칩</span>
      </div>
      <p className="panel p-3 text-sm font-bold">{table.message}</p>
      <div className="grid gap-2">
        {table.seats.slice(1).map((seat) => (
          <div key={seat.id} className="panel min-w-0 p-2">
            <p className="text-sm font-black">{seat.name}{table.toAct === seat.id ? " · 차례" : ""}</p>
            <p className="text-xs text-dim">{seat.folded ? "다이" : `${seat.stack}칩`}</p>
            <div className="card-row mt-1">
              {seat.cards.map((card, index) => (
                <PlayingCard key={`${card.r}-${card.s}-${index}`} card={card} hidden={!card.up && table.phase !== "between" && table.phase !== "over"} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="panel min-w-0 p-3">
        <p className="text-sm font-black">나 · {human.stack}칩{human.folded ? " · 다이" : ""}</p>
        <div className="card-row mt-2">
          {human.cards.map((card, index) => (
            <button
              key={`${card.r}-${card.s}-${index}`}
              type="button"
              className="card-hit"
              data-testid={`stud-card-${index}`}
              disabled={paused || (table.phase !== "discard" && table.phase !== "open")}
              onClick={() => {
                const next = table.phase === "discard" ? discardStud(table, index) : openStud(table, index);
                writeBlob("seven", next);
                fx("tap");
              }}
            >
              <PlayingCard card={card} hidden={!card.up && table.phase === "discard"} />
              <span className="sr-only">{cardLabel(card)}</span>
            </button>
          ))}
        </div>
      </div>
      {table.awards.length ? (
        <ul className="text-sm">
          {table.awards.map((award) => (
            <li key={award.seat}>{table.seats[award.seat].name} +{award.amount} {award.hand}</li>
          ))}
        </ul>
      ) : null}
      <PlayControlSlot>
      <div className="hand-actions">
        {mine ? (
          <div className="grid grid-cols-2 gap-2">
            {legal.includes("die") ? <button type="button" className="film-btn ghost" onClick={() => bet("die")}>다이</button> : null}
            {legal.includes("check") ? <button type="button" className="film-btn" onClick={() => bet("check")}>체크</button> : null}
            {legal.includes("call") ? <button type="button" className="film-btn" onClick={() => bet("call")}>콜</button> : null}
            {legal.includes("satgi") ? <button type="button" className="film-btn ghost" onClick={() => bet("satgi")}>삿기</button> : null}
            {legal.includes("half") ? <button type="button" className="film-btn ghost" onClick={() => bet("half")}>하프 {halfRaise(table, 0)}</button> : null}
          </div>
        ) : null}
        {table.phase === "between" ? <button type="button" className="film-btn" onClick={() => { writeBlob("seven", nextStud(table, nowMs() >>> 0)); fx("tap"); }}>다음 핸드</button> : null}
        {table.phase === "over" ? <button type="button" className="film-btn" onClick={() => { writeBlob("seven", rebuyStud(table, nowMs() >>> 0)); fx("tap"); }}>칩 다시</button> : null}
      </div>
      </PlayControlSlot>
      <RulesSheet title="규칙" lines={RULES} />
    </div>
  );

  function bet(action: "die" | "check" | "call" | "satgi" | "half") {
    writeBlob("seven", applyStud(table as StudState, action));
    fx(action === "die" ? "fail" : "tap");
  }
}
