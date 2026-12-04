"use client";

import { useEffect } from "react";
import { PlayControlSlot } from "@/components/play-controls";
import { PixelIcon } from "@/components/pixel-icon";
import { RulesSheet } from "@/components/rules-sheet";
import { fx } from "@/lib/feedback";
import { hwatuLabel, hwatuRows } from "@/lib/gostop/cards";
import {
  bombGo,
  bombMonths,
  continueGo,
  createGo,
  decideGo,
  humanGo,
  scoreSeat,
  shakeGo,
  shakeMonths,
  type GsState,
} from "@/lib/gostop/engine";
import { nowMs } from "@/lib/rng";
import { writeBlob } from "@/lib/storage";
import { useLatest } from "@/lib/use-latest";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

const RULES = [
  "맞고는 두 명, 각자 10장, 바닥 8장. 고스톱은 세 명, 각자 7장, 바닥 6장.",
  "같은 달 패를 내면 먹습니다. 바닥에 세 장이면 싹쓸이, 한 장도 없으면 깔았다가 뒤집기.",
  "쪽은 빈 달에 냈는데 같은 달이 뒤집힐 때. 따닥은 두 장 중 하나를 먹고 나머지가 뒤집힐 때. 뻑은 한 장을 맞췄는데 같은 달이 또 나올 때, 그 더미는 바닥에 남습니다.",
  "세 장을 쥐고 바닥의 마지막 한 장을 먹으면 폭탄입니다. 세 장을 흔들면 이겼을 때 두 배가 됩니다.",
  "광 3장은 3점, 비광이 낀 3광은 2점, 4광은 4점, 5광은 15점.",
  "고도리는 2·4·8월 열끗으로 5점. 홍단·청단·초단은 각 3점.",
  "띠와 열끗은 다섯 장부터 1점, 한 장마다 1점. 피는 열 장부터 1점. 쌍피와 국진은 두 장으로 칠 수 있어요.",
  "고를 하면 점수가 두 배. 고 뒤에 상대가 이기면 고박. 피 5장 이하면 피박, 광이 없으면 광박, 열끗이 없으면 멍박.",
];

function isGo(value: unknown): value is GsState {
  return Boolean(value && typeof value === "object" && (value as GsState).v === 1 && Array.isArray((value as GsState).seats));
}

function HwatuButton({ id, onClick, disabled, testId }: { id: number; onClick?: () => void; disabled?: boolean; testId?: string }) {
  const body = (
    <>
      <PixelIcon rows={hwatuRows(id)} scale={2} />
      <span>{hwatuLabel(id)}</span>
    </>
  );
  if (!onClick) return <span className="hwatu field">{body}</span>;
  return (
    <button type="button" className="hwatu" data-testid={testId} disabled={disabled} onClick={onClick}>
      {body}
    </button>
  );
}

export function GoStopGame({ paused, onScore }: GameProps) {
  const save = useSave();
  const table = isGo(save.blobs.gostop) ? save.blobs.gostop : null;
  const scoreRef = useLatest(onScore);

  useEffect(() => {
    if (table) scoreRef.current(Math.max(table.peak, table.seats[0].won));
  }, [table, scoreRef]);

  if (!table) {
    return (
      <div className="scroll-pad">
        <h2 className="text-2xl font-black">고스톱</h2>
        <p className="text-sm text-dim">두 명이면 맞고, 세 명이면 고스톱. 점수는 이 판에 남습니다.</p>
        <div className="flex gap-2">
          <button type="button" className="film-btn" onClick={() => start(2)}>맞고</button>
          <button type="button" className="film-btn ghost" onClick={() => start(3)}>세 명</button>
        </div>
        <RulesSheet title="규칙" lines={RULES} />
      </div>
    );
  }

  const seat = table.seats[table.turn];
  const mine = table.seats[0];
  const myScore = scoreSeat(mine);
  const shakes = !paused && table.phase === "play" && seat.human ? shakeMonths(seat) : [];
  const bombs = !paused && table.phase === "play" && seat.human ? bombMonths(seat, table.field) : [];

  return (
    <div className="scroll-pad" data-play>
      <div className="flex flex-wrap gap-2 text-sm font-bold">
        {table.seats.map((player) => {
          const score = scoreSeat(player);
          return (
            <span key={player.id} className="panel px-2 py-1">
              {player.name} {score.total}점 · {player.won >= 0 ? "+" : ""}{player.won}
              {table.turn === player.id ? " · 차례" : ""}
            </span>
          );
        })}
      </div>
      <p className="panel p-3 text-sm font-bold">{table.message}</p>
      <p className="text-xs text-dim">
        광 {myScore.brightCount} · 열끗 {myScore.animalCount} · 피 {myScore.piCount}
        {myScore.godori ? " · 고도리" : ""}{myScore.hong ? " · 홍단" : ""}{myScore.cheong ? " · 청단" : ""}{myScore.cho ? " · 초단" : ""}
      </p>
      <div className="hwatu-floor">
        {table.field.map((id) => <HwatuButton key={id} id={id} />)}
        {table.field.length === 0 ? <span className="text-sm text-dim">바닥이 비었습니다</span> : null}
      </div>
      {table.phase === "choose" ? (
        <div className="hwatu-floor">
          {table.choice.map((id) => (
            <HwatuButton key={id} id={id} testId="field-choice" onClick={() => commit(table.pendingHand ?? 0, id)} />
          ))}
        </div>
      ) : null}
      <div className="hwatu-hand">
        {mine.hand.map((id, index) => (
          <HwatuButton
            key={id}
            id={id}
            testId="hand-card"
            disabled={paused || table.turn !== 0 || (table.phase !== "play" && table.phase !== "choose")}
            onClick={() => commit(index, null)}
          />
        ))}
      </div>
      <PlayControlSlot>
      <div className="hand-actions">
        {shakes.map((month) => (
          <button key={month} type="button" className="film-btn ghost" onClick={() => { writeBlob("gostop", shakeGo(table, month)); fx("tap"); }}>
            {month}월 흔들기
          </button>
        ))}
        {bombs.map((month) => (
          <button key={month} type="button" className="film-btn" onClick={() => { writeBlob("gostop", bombGo(table, month)); fx("score"); }}>
            {month}월 폭탄
          </button>
        ))}
        {table.phase === "decide" && table.turn === 0 && !paused ? (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="film-btn" onClick={() => { writeBlob("gostop", decideGo(table, true)); fx("tap"); }}>고</button>
            <button type="button" className="film-btn ghost" onClick={() => { writeBlob("gostop", decideGo(table, false)); fx("win"); }}>스톱</button>
          </div>
        ) : null}
        {table.phase === "over" ? (
          <button type="button" className="film-btn" onClick={() => { writeBlob("gostop", continueGo(table, nowMs() >>> 0)); fx("tap"); }}>
            다음 판
          </button>
        ) : null}
      </div>
      </PlayControlSlot>
      <RulesSheet title="규칙" lines={RULES} />
    </div>
  );

  function start(players: 2 | 3) {
    writeBlob("gostop", createGo(players, nowMs() >>> 0));
    fx("tap");
  }

  function commit(index: number, choice: number | null) {
    if (!table) return;
    writeBlob("gostop", humanGo(table, index, choice));
    fx("tap");
  }
}
