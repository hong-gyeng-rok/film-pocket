"use client";

import { useEffect, useState } from "react";
import { PlayingCard } from "@/components/playing-card";
import { RulesSheet } from "@/components/rules-sheet";
import {
  avoidRoom,
  cardValue,
  createRun,
  isMonster,
  isPotion,
  isWeapon,
  playCard,
  scoreRun,
  weaponAllows,
  type RunState,
} from "@/lib/scoundrel/engine";
import { useLatest } from "@/lib/use-latest";
import type { GameProps } from "@/lib/types";
import type { Card } from "@/lib/poker/engine";

const RULES = [
  "44장. 빨간 에이스와 빨간 그림 카드는 빼요.",
  "스페이드·클럽은 괴물(J11 Q12 K13 A14). 맨손이면 숫자만큼, 무기면 차이만큼 체력이 줄어요.",
  "다이아는 무기. 그 무기로 쓰러뜨린 괴물보다 더 약한 괴물만 이어서 벨 수 있어요.",
  "하트는 물약. 한 방에서 하나만 마시고, 최대 체력은 20.",
  "방 4장 중 3장을 처리하면 남은 1장에 새 패가 붙어요. 방을 피하는 것은 연속으로 두 번 못 해요.",
];

const SUIT = ["스페이드", "하트", "다이아", "클럽"];

export function ScoundrelGame({ paused, onScore }: GameProps) {
  const scoreRef = useLatest(onScore);
  const [run, setRun] = useState<RunState | null>(null);
  const [seed, setSeed] = useState(1);

  useEffect(() => {
    if (run && run.phase !== "play") scoreRef.current(scoreRun(run));
  }, [run, scoreRef]);

  if (!run) {
    return (
      <div className="scroll-pad">
        <h2 className="text-2xl font-black">카드 던전</h2>
        <p className="text-sm">체력 20으로 44장의 던전에 들어갑니다.</p>
        <button type="button" className="film-btn" disabled={paused} onClick={() => { const next = (Math.random() * 1e9) >>> 0; setSeed(next); setRun(createRun(next)); }}>
          입장
        </button>
        <RulesSheet title="규칙" lines={RULES} />
      </div>
    );
  }

  const weaponText = run.weapon ? `무기 ${run.weapon.r}${run.lastKill ? ` · ${run.lastKill} 미만` : ""}` : "무기 없음";

  return (
    <div className="scroll-pad">
      <div className="flex items-center justify-between text-sm font-black">
        <span>HP {run.hp}/20</span>
        <span>덱 {run.deck.length}</span>
        <span>{weaponText}</span>
      </div>
      <div className="panel h-3 overflow-hidden"><span className="block h-full bg-accent" style={{ width: `${(run.hp / 20) * 100}%` }} /></div>
      <p className="text-sm font-bold">{run.message}</p>
      <div className="flex flex-col gap-2">
        {run.room.map((card, index) => (
          <div key={`${card.s}-${card.r}-${index}`} className="flex min-w-0 items-center gap-2">
            <PlayingCard card={card} />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="truncate text-sm font-black">{label(card)}</span>
              {isMonster(card) ? (
                <div className="grid grid-cols-2 gap-1">
                  <button type="button" className="film-btn" disabled={paused || run.phase !== "play" || !weaponAllows(run, card.r)} onClick={() => act(index, "weapon")}>
                    무기 {Math.max(0, card.r - (run.weapon?.r ?? 0))}
                  </button>
                  <button type="button" className="film-btn ghost" disabled={paused || run.phase !== "play"} onClick={() => act(index, "bare")}>
                    맨손 {card.r}
                  </button>
                </div>
              ) : (
                <button type="button" className="film-btn" disabled={paused || run.phase !== "play"} onClick={() => act(index, "auto")}>
                  {isWeapon(card) ? "장착" : run.potionUsed ? "버리기" : `마시기 +${card.r}`}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="hand-actions">
        <button type="button" className="film-btn ghost" disabled={paused || !run.canAvoid || run.played > 0 || run.phase !== "play"} onClick={() => setRun(avoidRoom(run))}>
          이 방 피하기
        </button>
        {run.phase !== "play" ? (
          <button type="button" className="film-btn" onClick={() => setRun(createRun((seed + 1) >>> 0))}>
            새 던전 · 점수 {scoreRun(run)}
          </button>
        ) : null}
      </div>
      <RulesSheet title="규칙" lines={RULES} />
    </div>
  );

  function act(index: number, mode: "auto" | "weapon" | "bare") {
    setRun(playCard(run as RunState, index, mode));
  }
}

function label(card: Card) {
  const rank = card.r === 14 ? "A" : card.r === 13 ? "K" : card.r === 12 ? "Q" : card.r === 11 ? "J" : String(card.r);
  const kind = isMonster(card) ? "괴물" : isWeapon(card) ? "무기" : isPotion(card) ? "물약" : "";
  return `${SUIT[card.s]} ${rank} · ${kind} ${cardValue(card)}`;
}
