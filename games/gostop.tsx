"use client";

import { useEffect } from "react";
import { PlayControlSlot } from "@/components/play-controls";
import { PixelIcon } from "@/components/pixel-icon";
import { RulesSheet } from "@/components/rules-sheet";
import { fx } from "@/lib/feedback";
import { hwatu, hwatuLabel, hwatuRows, monthOf } from "@/lib/gostop/cards";
import { captureFacts, stopOutlook, type StopSeat } from "@/lib/gostop/score";
import {
  bombGo,
  bombMonths,
  continueGo,
  createGo,
  decideGo,
  humanGo,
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

function outlookFor(table: GsState) {
  const seatOf = (player: GsState["seats"][number]): StopSeat => ({
    name: player.name,
    cards: player.captured.map((id) => hwatu(id)),
    bonusPi: player.bonusPi,
    bonusPoints: player.bonusPoints,
    gos: player.gos,
    shakes: player.shakes,
  });
  return stopOutlook(seatOf(table.seats[0]), table.seats.slice(1).map(seatOf));
}

function CaptureStrip({ seat, active }: { seat: GsState["seats"][number]; active: boolean }) {
  const facts = captureFacts(
    seat.captured.map((id) => hwatu(id)),
    seat.bonusPi,
    seat.bonusPoints,
  );
  const multiple = 2 ** seat.shakes;
  return (
    <section className={`capture-strip${active ? " live" : ""}`} data-testid="capture-strip">
      <p className="capture-top">
        <b>{seat.name}{active ? " · 차례" : ""}</b>
        <span>{facts.score.total}점</span>
        <span>고 {seat.gos}</span>
        <span>흔들·폭탄 ×{multiple}</span>
      </p>
      <p className="capture-line">
        <span>광 {facts.brightIds.length}</span>
        {facts.brightIds.map((id) => <PixelIcon key={id} rows={hwatuRows(id)} scale={1} />)}
        <span>홍{facts.hong}/3 청{facts.cheong}/3 초{facts.cho}/3</span>
        <span>고도리 {facts.godoriHave}/3</span>
        {facts.godoriIds.map((id) => <PixelIcon key={id} rows={hwatuRows(id)} scale={1} />)}
        <span>피 {facts.score.piCount}{facts.doubles ? ` · 쌍피 ${facts.doubles}` : ""}</span>
      </p>
    </section>
  );
}

function HwatuButton({
  id,
  onClick,
  disabled,
  testId,
  matchCount = 0,
}: {
  id: number;
  onClick?: () => void;
  disabled?: boolean;
  testId?: string;
  matchCount?: number;
}) {
  const tag = matchCount >= 3 ? "싹쓸" : matchCount === 2 ? "선택" : matchCount === 1 ? "짝" : "";
  const body = (
    <>
      <PixelIcon rows={hwatuRows(id)} scale={2} />
      <span>{hwatuLabel(id)}</span>
      {tag ? (
        <span
          className="w-full px-0.5 text-[9px] font-black leading-tight"
          style={{ background: "var(--dmg-ink)", color: "var(--dmg-lcd)" }}
        >
          {tag}
        </span>
      ) : null}
    </>
  );
  if (!onClick) return <span className="hwatu field">{body}</span>;
  return (
    <button
      type="button"
      className="hwatu"
      style={matchCount > 0 ? { boxShadow: "inset 0 0 0 2px var(--dmg-ink)" } : undefined}
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
    >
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
  const shakes = !paused && table.phase === "play" && seat.human ? shakeMonths(seat) : [];
  const bombs = !paused && table.phase === "play" && seat.human ? bombMonths(seat, table.field) : [];

  const fieldMonths = new Map<number, number>();
  for (const cardId of table.field) {
    const m = monthOf(cardId);
    fieldMonths.set(m, (fieldMonths.get(m) ?? 0) + 1);
  }

  const ordered = [mine, ...table.seats.filter((player) => player.id !== 0)];
  const outlook = table.phase === "decide" && table.turn === 0 ? outlookFor(table) : null;

  return (
    <div className="play-frame">
      <div className="capture-board" data-testid="captures">
        {ordered.map((player) => (
          <CaptureStrip key={player.id} seat={player} active={table.turn === player.id} />
        ))}
      </div>
      <div className="gostop-table" data-play>
        <div className="flex items-center justify-between gap-2 text-xs font-bold text-dim">
          <span>바닥 {table.field.length}장 · 덱 {table.deck.length}장</span>
          <span>누적 {mine.won}점</span>
        </div>
        <p className="panel p-2 text-sm font-bold">{table.message}</p>
        <div className="hwatu-floor">
          {table.field.map((id) => <HwatuButton key={id} id={id} />)}
          {table.field.length === 0 ? <span className="text-sm text-dim">바닥이 비었습니다</span> : null}
        </div>
        {table.phase === "choose" ? (
          <div className="panel p-2">
            <p className="mb-1.5 text-xs font-black">먹을 바닥 패를 고르세요</p>
            <div className="hwatu-floor">
              {table.choice.map((id) => (
                <HwatuButton key={id} id={id} testId="field-choice" onClick={() => commit(table.pendingHand ?? 0, id)} />
              ))}
            </div>
          </div>
        ) : null}
        <div className="hwatu-hand">
          {mine.hand.map((id, index) => {
            const matchCount = table.phase === "play" && table.turn === 0 ? fieldMonths.get(monthOf(id)) ?? 0 : 0;
            return (
              <HwatuButton
                key={id}
                id={id}
                testId="hand-card"
                matchCount={matchCount}
                disabled={paused || table.turn !== 0 || (table.phase !== "play" && table.phase !== "choose")}
                onClick={() => commit(index, null)}
              />
            );
          })}
        </div>
        <PlayControlSlot>
          <div className="hand-actions">
            {shakes.map((month) => (
              <button key={month} type="button" className="film-btn ghost" onClick={() => { writeBlob("gostop", shakeGo(table, month)); fx("score"); }}>
                {month}월 흔들기
              </button>
            ))}
            {bombs.map((month) => (
              <button key={month} type="button" className="film-btn" onClick={() => { writeBlob("gostop", bombGo(table, month)); fx("win"); }}>
                {month}월 폭탄
              </button>
            ))}
            {outlook && !paused ? (
              <div className="decide-hint" data-testid="decide-hint">
                <p>나 {outlook.myTotal}점 · {outlook.rows.map((row) => `${row.name} ${row.total}점${row.shakes ? ` ×${2 ** row.shakes}` : ""}`).join(" · ")}</p>
                <p>지금 스톱 +{outlook.payout}</p>
                <p>{outlook.hint}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" className="film-btn" onClick={() => { writeBlob("gostop", decideGo(table, true)); fx("score"); }}>고</button>
                  <button type="button" className="film-btn ghost" onClick={() => { writeBlob("gostop", decideGo(table, false)); fx("win"); }}>스톱</button>
                </div>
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
    </div>
  );

  function start(players: 2 | 3) {
    writeBlob("gostop", createGo(players, nowMs() >>> 0));
    fx("tap");
  }

  function commit(index: number, choice: number | null) {
    if (!table) return;
    const prevWon = table.seats[0].won;
    const next = humanGo(table, index, choice);
    writeBlob("gostop", next);
    if (next.phase === "over") fx(next.seats[0].won > prevWon ? "win" : "fail");
    else if (next.phase === "decide") fx("score");
    else fx("tap");
  }
}
