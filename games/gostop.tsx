"use client";

import { useEffect, useState } from "react";
import { PlayControlSlot } from "@/components/play-controls";
import { PixelIcon } from "@/components/pixel-icon";
import { RulesSheet } from "@/components/rules-sheet";
import { fx } from "@/lib/feedback";
import { hwatu, hwatuLabel, hwatuRows, monthOf } from "@/lib/gostop/cards";
import { captureFacts, nagariMultiplier, stopOutlook, winThreshold, type StopSeat } from "@/lib/gostop/score";
import {
  advanceGo,
  bombGo,
  bombMonths,
  continueGo,
  createGo,
  decideGo,
  flipDeck,
  freeFlipGo,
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
  "맞고(2인)는 각자 10장·바닥 8장·7점부터, 고스톱(3인)은 각자 7장·바닥 6장·3점부터 고/스톱.",
  "한 턴은 ① 손패 1장 내기 → ② 중앙 덱에서 1장 뒤집기 순서로 진행됩니다.",
  "낸 패나 뒤집은 패가 바닥 2장과 맞으면 먹을 1장을 고릅니다. 3장이 깔려 있으면 4장을 모두 먹습니다.",
  "쪽(빈 달에 낸 뒤 같은 달 뒤집기)·따닥(2장 중 1장 먹고 남은 1장 뒤집기)·판쓸이·뻑 먹기·폭탄은 상대 피 1장을 뺏습니다.",
  "1장을 맞췄는데 같은 달이 뒤집히면 뻑(바닥에 3장 묶임). 한 판에 3뻑이면 즉시 승리합니다.",
  "같은 달 3장을 흔들면 ×2배. 바닥의 1장을 폭탄으로 먹으면 ×2배·피 뺏기 + 패를 안 내고 덱만 뒤집는 빈 턴 2회.",
  "광 3장 3점(비광 포함 2점), 4광 4점, 5광 15점. 고도리 5점, 홍·청·초단 각 3점. 열끗·띠 5장부터, 피 10장부터 1점.",
  "1고 +1점, 2고 +2점, 3고부터 +1점과 ×2배씩. 피박(맞고 7장·3인 5장 이하), 광박, 멍따(열끗 7장 이상), 고박 각 ×2. 아무도 못 나면 나가리(다음 판 ×2).",
];

function isGo(value: unknown): value is GsState {
  return Boolean(value && typeof value === "object" && (value as GsState).v === 2 && Array.isArray((value as GsState).seats));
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
  return stopOutlook(seatOf(table.seats[0]), table.seats.slice(1).map(seatOf), table.players, table.nagari);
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
        {seat.freeFlips > 0 ? <span>빈턴 {seat.freeFlips}</span> : null}
      </p>
      <p className="capture-line">
        <span>광 {facts.brightIds.length}</span>
        {facts.brightIds.map((id) => <PixelIcon key={id} rows={hwatuRows(id)} scale={1} />)}
        <span>열끗 {facts.score.animalCount}</span>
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
  tag = "",
  highlight = false,
}: {
  id: number;
  onClick?: () => void;
  disabled?: boolean;
  testId?: string;
  tag?: string;
  highlight?: boolean;
}) {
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
  if (!onClick) return <span className={`hwatu field${highlight ? " highlight" : ""}`}>{body}</span>;
  return (
    <button
      type="button"
      className="hwatu"
      style={highlight ? { boxShadow: "inset 0 0 0 2px var(--dmg-ink)" } : undefined}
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
  const [peekSeed, setPeekSeed] = useState<number | null>(null);
  const scoreRef = useLatest(onScore);

  useEffect(() => {
    if (table) scoreRef.current(Math.max(table.peak, table.seats[0].won));
  }, [table, scoreRef]);

  useEffect(() => {
    if (!table || paused) return;
    const isAiPlay = table.phase === "play" && !table.seats[table.turn].human;
    const isAutoStep = isAiPlay || table.phase === "flip" || table.phase === "resolve";
    if (!isAutoStep) return;

    const delay = table.phase === "flip" ? 360 : table.phase === "resolve" ? 460 : 400;
    const timer = window.setTimeout(() => {
      const prevWon = table.seats[0].won;
      const next = advanceGo(table);
      writeBlob("gostop", next);
      if (next.phase === "over") {
        fx(next.seats[0].won > prevWon ? "win" : next.endedByNagari ? "tap" : "fail");
      } else if (next.phase === "decide") {
        fx("score");
      } else if (next.phase === "resolve" && next.turnAction?.events.some((e) => e === "jjok" || e === "ttadak" || e === "ppuk" || e === "clear" || e === "bomb")) {
        fx("score");
      } else {
        fx("tap");
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [table, paused]);

  if (!table) {
    return (
      <div className="scroll-pad">
        <h2 className="text-2xl font-black">고스톱</h2>
        <p className="text-sm text-dim">두 명이면 맞고(7점), 세 명이면 고스톱(3점). 손패를 내고 덱에서 한 장을 뒤집습니다.</p>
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
  const myTurnPlay = !paused && table.phase === "play" && seat.human;
  const shakes = myTurnPlay ? shakeMonths(seat) : [];
  const bombs = myTurnPlay ? bombMonths(seat, table.field) : [];
  const canFreeFlip = myTurnPlay && mine.freeFlips > 0;
  const canTapDeck = !paused && ((table.phase === "flip" && seat.human) || canFreeFlip);

  const fieldMonths = new Map<number, number>();
  for (const cardId of table.field) {
    const m = monthOf(cardId);
    fieldMonths.set(m, (fieldMonths.get(m) ?? 0) + 1);
  }

  const parkedIds = table.turnAction?.parked ?? [];
  const floorCards = [...table.field, ...parkedIds];
  const parkedSet = new Set(parkedIds);

  const ordered = [mine, ...table.seats.filter((player) => player.id !== 0)];
  const outlook = table.phase === "decide" && table.turn === 0 ? outlookFor(table) : null;
  const targetScore = winThreshold(table.players);

  const shownPlayed = table.turnAction ? table.turnAction.playedCard : table.lastPlayed;
  const shownFlip = table.turnAction ? table.turnAction.flippedCard : table.lastFlip;

  return (
    <div className="play-frame">
      <div className="capture-board" data-testid="captures">
        {ordered.map((player) => (
          <CaptureStrip key={player.id} seat={player} active={table.turn === player.id} />
        ))}
      </div>
      <div className="gostop-table" data-play>
        <div className="flex items-center justify-between gap-2 text-xs font-bold text-dim">
          <span>
            바닥 {table.field.length}장 · 목표 {targetScore}점
            {table.nagari > 0 ? ` · 나가리 ×${nagariMultiplier(table.nagari)}` : ""}
          </span>
          <span>누적 {mine.won}점</span>
        </div>

        <div className="gostop-deck-strip">
          <button
            type="button"
            className={`deck-pile${canTapDeck ? " ready" : ""}`}
            data-testid="deck-pile"
            disabled={!canTapDeck}
            onClick={() => {
              if (table.phase === "flip") {
                writeBlob("gostop", flipDeck(table));
                fx("tap");
              } else if (canFreeFlip) {
                writeBlob("gostop", freeFlipGo(table));
                fx("tap");
              }
            }}
          >
            <span>덱 {table.deck.length}장</span>
            <small className="text-[9px] font-bold">
              {table.phase === "flip" ? "뒤집기!" : canFreeFlip ? `빈턴 ${mine.freeFlips}` : "더미"}
            </small>
          </button>

          <div className="turn-cards" data-testid="turn-preview">
            <div className="turn-card-slot">
              {shownPlayed != null ? <PixelIcon rows={hwatuRows(shownPlayed)} scale={1} /> : null}
              <div className="turn-card-label">
                <small>낸 패</small>
                <span>
                  {table.turnAction?.bombMonth != null
                    ? `${table.turnAction.bombMonth}월 폭탄`
                    : shownPlayed != null
                      ? hwatuLabel(shownPlayed)
                      : "대기"}
                </span>
              </div>
            </div>
            <span className="text-xs font-black text-dim" aria-hidden>→</span>
            <div className="turn-card-slot">
              {shownFlip != null ? <PixelIcon rows={hwatuRows(shownFlip)} scale={1} /> : null}
              <div className="turn-card-label">
                <small>덱 뒤집기</small>
                <span>
                  {table.phase === "flip"
                    ? "뒤집는 중…"
                    : shownFlip != null
                      ? hwatuLabel(shownFlip)
                      : "대기"}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="panel p-2">
          <p className="text-sm font-bold">{table.message}</p>
          {table.log.length > 0 && table.log[0] !== table.message ? (
            <p className="mt-0.5 text-[11px] font-bold text-dim">{table.log[0]}</p>
          ) : table.log.length > 1 ? (
            <p className="mt-0.5 text-[11px] font-bold text-dim">{table.log[1]}</p>
          ) : null}
        </div>

        <div className="hwatu-floor">
          {floorCards.map((id) => {
            const isParked = parkedSet.has(id);
            const isPpuk = table.ppukMonths.includes(monthOf(id));
            const isRecentFlip = id === table.lastFlip && !isParked;
            const isRecentPlay = id === table.lastPlayed && !isParked;
            const tag = isParked ? "짝?" : isPpuk ? "뻑" : isRecentFlip ? "뒤집" : isRecentPlay ? "냄" : "";
            return (
              <HwatuButton
                key={id}
                id={id}
                tag={tag}
                highlight={isParked || isRecentFlip || isRecentPlay}
              />
            );
          })}
          {floorCards.length === 0 ? <span className="text-sm text-dim">바닥이 비었습니다</span> : null}
        </div>

        {table.phase === "choose-hand" || table.phase === "choose-draw" ? (
          <div className="panel p-2">
            <p className="mb-1.5 text-xs font-black">
              {table.phase === "choose-draw" && table.turnAction?.flippedCard != null
                ? `뒤집은 ${hwatuLabel(table.turnAction.flippedCard)} — 먹을 바닥 패를 고르세요`
                : "먹을 바닥 패를 고르세요"}
            </p>
            <div className="hwatu-floor">
              {table.choice.map((id) => (
                <HwatuButton key={id} id={id} testId="field-choice" highlight onClick={() => commit(table.pendingHand ?? 0, id)} />
              ))}
            </div>
          </div>
        ) : null}

        <div className="hwatu-hand">
          {mine.hand.map((id, index) => {
            const matchCount = myTurnPlay ? fieldMonths.get(monthOf(id)) ?? 0 : 0;
            const tag = matchCount >= 3 ? "싹" : matchCount === 2 ? "선택" : matchCount === 1 ? "짝" : "";
            return (
              <HwatuButton
                key={id}
                id={id}
                testId="hand-card"
                tag={tag}
                highlight={matchCount > 0}
                disabled={paused || table.turn !== 0 || table.phase !== "play"}
                onClick={() => commit(index, null)}
              />
            );
          })}
        </div>

        <PlayControlSlot>
          <div className="hand-actions">
            {canFreeFlip ? (
              <button
                type="button"
                className="film-btn"
                data-testid="free-flip"
                onClick={() => {
                  writeBlob("gostop", freeFlipGo(table));
                  fx("tap");
                }}
              >
                빈 턴 · 덱 뒤집기 ({mine.freeFlips})
              </button>
            ) : null}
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
            {table.phase === "over" && peekSeed === table.seed ? (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="film-btn ghost" onClick={() => setPeekSeed(null)}>
                  결과 보기
                </button>
                <button type="button" className="film-btn" onClick={() => { setPeekSeed(null); writeBlob("gostop", continueGo(table, nowMs() >>> 0)); fx("tap"); }}>
                  다음 판
                </button>
              </div>
            ) : null}
          </div>
        </PlayControlSlot>
        <RulesSheet title="규칙" lines={RULES} />
      </div>
      {table.phase === "over" && !paused && peekSeed !== table.seed ? (() => {
        const s = table.settlement;
        const kind = s?.kind ?? (table.endedByNagari ? "nagari" : table.winnerId === 0 ? "win" : "loss");
        const title =
          kind === "win"
            ? "승리!"
            : kind === "nagari"
              ? "나가리 (무승부)"
              : `패배 · ${s?.winnerName ?? "상대"} 승리`;
        const subtitle =
          kind === "win"
            ? `내가 ${s?.reason ?? "스톱"} · 기본 ${s?.baseScore ?? 0}점`
            : kind === "nagari"
              ? `아무도 나지 못함 · 다음 판 ×${nagariMultiplier(table.nagari)}`
              : `${s?.winnerName ?? "상대"} ${s?.reason ?? "스톱"} · 기본 ${s?.baseScore ?? 0}점`;
        const myDelta = s?.myDelta ?? 0;
        const deltaLabel =
          kind === "nagari"
            ? "점수 변동 없음"
            : `내 정산 ${myDelta >= 0 ? `+${myDelta}` : `${myDelta}`}점 (누적 ${mine.won}점)`;

        return (
          <div className="result-scrim" data-testid="gostop-result">
            <div className="result-card setup">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="px-2 py-0.5 text-xs font-black"
                  style={{
                    background: kind === "win" ? "var(--dmg-ink)" : "var(--dmg-soft)",
                    color: kind === "win" ? "var(--dmg-lcd)" : "var(--dmg-ink)",
                    border: "2px solid var(--dmg-ink)",
                  }}
                >
                  {kind === "win" ? "WIN" : kind === "nagari" ? "DRAW" : "LOSE"}
                </span>
                <span className="text-xs font-black text-ember">{subtitle}</span>
              </div>

              <h2 className="mt-2 text-2xl font-black">{title}</h2>
              <p className="mt-1 text-base font-black">{deltaLabel}</p>

              {s?.scoreBreakdown.length ? (
                <div className="mt-2.5 flex flex-wrap gap-1 text-[11px] font-bold">
                  {s.scoreBreakdown.map((item) => (
                    <span key={item} className="d20-pill">{item}</span>
                  ))}
                  {s.multipliers.map((item) => (
                    <span key={item} className="d20-pill">{item}</span>
                  ))}
                </div>
              ) : null}

              {s?.rows.length ? (
                <ul className="mt-2.5 flex flex-col gap-1 border-t-2 border-accent pt-2 text-xs font-bold">
                  {s.rows.map((row) => (
                    <li key={row.seatId} className="flex items-center justify-between gap-2">
                      <span>
                        {row.name} ({row.score}점)
                        {row.baks.length ? ` · ${row.baks.join("·")}` : ""}
                      </span>
                      <span className="font-black">
                        {row.delta > 0 ? `+${row.delta}` : row.delta < 0 ? `${row.delta}` : "0"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}

              {s?.finalAction ? (
                <p className="mt-2 border-t-2 border-line pt-1.5 text-[11px] font-bold text-dim">
                  마지막 수 · {s.finalAction}
                </p>
              ) : null}

              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className="film-btn ghost"
                  onClick={() => setPeekSeed(table.seed)}
                >
                  판 보기
                </button>
                <button
                  type="button"
                  className="film-btn"
                  onClick={() => {
                    setPeekSeed(null);
                    writeBlob("gostop", continueGo(table, nowMs() >>> 0));
                    fx("tap");
                  }}
                >
                  다음 판
                </button>
              </div>
            </div>
          </div>
        );
      })() : null}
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
    if (next.phase === "over") fx(next.seats[0].won > prevWon ? "win" : next.endedByNagari ? "tap" : "fail");
    else if (next.phase === "decide") fx("score");
    else fx("tap");
  }
}
