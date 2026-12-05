"use client";

import { useEffect, useState } from "react";
import { RulesSheet } from "@/components/rules-sheet";
import { fx } from "@/lib/feedback";
import {
  applyBoost,
  canAffordChoice,
  chooseOption,
  CLASSES,
  confirmRoll,
  createRun,
  estimateSuccessChance,
  getBoostPower,
  getCheckModifiers,
  getClassDef,
  getEvent,
  getRelic,
  nextFloor,
  ownedRelics,
  pickRelic,
  rerollCheck,
} from "@/lib/d20-dungeon/engine";
import type { ClassId, DungeonRunState, StatKey } from "@/lib/d20-dungeon/types";
import { nowMs } from "@/lib/rng";
import { writeBlob } from "@/lib/storage";
import { useLatest } from "@/lib/use-latest";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

const RULES = [
  "전사·도적·마법사 중 하나를 골라 1층부터 12층 보스까지 돌파하는 D20 던전입니다.",
  "각 층 조우에서 3개 선택지 중 하나를 고르면 1d20 + 스탯 보정 + 유물 보정으로 DC 판정을 합니다.",
  "굴림 전이나 직후에 리롤(재굴림) 또는 보정(+3) 토큰을 써서 아슬아슬한 실패를 뒤집을 수 있습니다.",
  "자연 20은 대성공(무조건 성공 + HP/골드 보너스), 자연 1은 대실패(추가 피해, 리롤로만 회피)입니다.",
  "판정에 실패해도 즉시 끝나지 않고 HP가 0이 될 때만 원정이 종료됩니다.",
];

const STAT_LABEL: Record<StatKey, string> = {
  STR: "STR",
  DEX: "DEX",
  INT: "INT",
  NONE: "무판정",
};

function isRun(value: unknown): value is DungeonRunState {
  return Boolean(
    value &&
      typeof value === "object" &&
      (value as DungeonRunState).v === 1 &&
      typeof (value as DungeonRunState).currentEventId === "string",
  );
}

function fmtSigned(n: number) {
  return n >= 0 ? `+${n}` : `${n}`;
}

export function D20DungeonGame({ paused, onScore }: GameProps) {
  const save = useSave();
  const run = isRun(save.blobs["d20-dungeon"]) ? save.blobs["d20-dungeon"] : null;
  const [showRelics, setShowRelics] = useState(false);
  const [preBoost, setPreBoost] = useState(false);
  const scoreRef = useLatest(onScore);

  useEffect(() => {
    if (!run) return;
    const progress = run.phase === "victory" ? run.maxFloor : Math.max(run.clearedFloors, run.floor - 1);
    if (progress > 0) scoreRef.current(progress);
  }, [run, scoreRef]);

  const commit = (next: DungeonRunState, sound: "tap" | "score" | "win" | "fail" = "tap") => {
    writeBlob("d20-dungeon", next);
    fx(sound);
  };

  if (!run) {
    return (
      <div className="scroll-pad">
        <header>
          <p className="text-xs font-bold tracking-[0.16em] text-ember">12F D20 TEXT DUNGEON</p>
          <h2 className="mt-1 text-2xl font-black">직업을 고르세요</h2>
          <p className="mt-1 text-xs leading-5 text-dim">
            주사위 눈금과 보정, 유물 조합으로 12층 수호자를 돌파하세요.
          </p>
        </header>

        <div className="flex flex-col gap-2.5">
          {CLASSES.map((cls) => (
            <button
              key={cls.id}
              type="button"
              className="d20-class-card"
              data-testid={`class-${cls.id}`}
              disabled={paused}
              onClick={() => {
                setPreBoost(false);
                setShowRelics(false);
                commit(createRun(cls.id, nowMs() >>> 0), "tap");
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-black">{cls.name}</span>
                <span className="text-xs font-bold text-ember">HP {cls.maxHp} · {cls.gold}G</span>
              </div>
              <p className="mt-1 text-xs text-dim">{cls.summary}</p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-bold">
                <span className="d20-pill">STR +{cls.stats.STR}</span>
                <span className="d20-pill">DEX +{cls.stats.DEX}</span>
                <span className="d20-pill">INT +{cls.stats.INT}</span>
                <span className="d20-pill">리롤 {cls.rerolls}</span>
                <span className="d20-pill">보정 {cls.boosts}</span>
                {cls.startRelics > 0 ? <span className="d20-pill">유물 +{cls.startRelics}</span> : null}
              </div>
            </button>
          ))}
        </div>

        <RulesSheet title="규칙" lines={RULES} />
      </div>
    );
  }

  const cls = getClassDef(run.classId);
  const event = getEvent(run.currentEventId);
  const relics = ownedRelics(run);
  const boostPower = getBoostPower(run);
  const hpPct = Math.max(0, Math.min(100, Math.round((run.hp / Math.max(1, run.maxHp)) * 100)));
  const usePreBoost = preBoost && run.boosts > 0;

  return (
    <div className="scroll-pad">
      {/* Compact Portrait HUD */}
      <section className="panel p-2.5" aria-label="상태">
        <div className="flex items-center justify-between gap-2 text-xs font-black">
          <span>
            {run.floor}/{run.maxFloor}F{event.isBoss ? " · BOSS" : ""} · {cls.name}
          </span>
          <div className="flex items-center gap-2">
            <span>{run.gold}G</span>
            <button
              type="button"
              className="d20-mini-btn"
              aria-expanded={showRelics}
              onClick={() => setShowRelics((open) => !open)}
            >
              유물 {relics.length}
            </button>
          </div>
        </div>

        <div className="mt-1.5 flex items-center gap-2">
          <span className="text-[11px] font-black">HP {run.hp}/{run.maxHp}</span>
          <div className="gb-bar flex-1">
            <span style={{ width: `${hpPct}%` }} />
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] font-bold">
          <span>
            STR {fmtSigned(run.stats.STR)} · DEX {fmtSigned(run.stats.DEX)} · INT {fmtSigned(run.stats.INT)}
          </span>
          <span className="text-ember">
            리롤 {run.rerolls} · 보정(+{boostPower}) {run.boosts}
          </span>
        </div>
      </section>

      {showRelics ? (
        <section className="panel p-2.5" aria-label="보유 유물">
          <p className="mb-1.5 text-xs font-black">보유 유물 ({relics.length})</p>
          {relics.length === 0 ? (
            <p className="text-xs text-dim">아직 획득한 유물이 없습니다.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {relics.map((relic) => (
                <li key={relic.id} className="border-2 border-accent px-2 py-1 text-xs">
                  <p className="font-black">{relic.name}</p>
                  <p className="text-[11px] text-dim">{relic.description}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* Encounter Phase */}
      {run.phase === "encounter" ? (
        <>
          <article className="panel p-3.5" data-testid="encounter-card">
            <p className="text-[11px] font-black tracking-wider text-ember">
              {event.isBoss ? "FINAL BOSS · 12층" : `${run.floor}층 조우`}
            </p>
            <h2 className="mt-1 text-lg font-black">{event.title}</h2>
            <p className="mt-2 text-sm leading-6">{event.description}</p>
          </article>

          {run.boosts > 0 ? (
            <button
              type="button"
              className={usePreBoost ? "film-btn min-h-[38px] text-xs" : "film-btn ghost min-h-[38px] text-xs"}
              aria-pressed={usePreBoost}
              disabled={paused}
              onClick={() => setPreBoost((v) => !v)}
            >
              {usePreBoost
                ? `굴림 전 보정 +${boostPower} 예약됨 (탭해 해제)`
                : `굴림 전 보정 +${boostPower} 미리 걸기 (남은 ${run.boosts})`}
            </button>
          ) : null}

          <div className="flex flex-col gap-2">
            {event.choices.map((choice) => {
              const affordable = canAffordChoice(run, choice);
              const mods = getCheckModifiers(run, choice.stat, choice.dc);
              const chance = estimateSuccessChance(run, choice);
              const isCheck = choice.stat !== "NONE";
              const cost = !isCheck && (choice.onSuccess.goldDelta ?? 0) < 0 ? Math.abs(choice.onSuccess.goldDelta ?? 0) : 0;

              return (
                <button
                  key={choice.id}
                  type="button"
                  className="d20-choice"
                  data-testid="d20-choice"
                  disabled={paused || !affordable}
                  onClick={() => {
                    const next = chooseOption(run, choice.id, usePreBoost);
                    setPreBoost(false);
                    if (next.phase === "gameover") commit(next, "fail");
                    else if (next.phase === "victory") commit(next, "win");
                    else if (next.phase === "relic-pick") commit(next, "score");
                    else commit(next, "tap");
                  }}
                >
                  <span className="text-left text-sm font-black leading-snug">{choice.label}</span>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] font-bold">
                    {isCheck ? (
                      <>
                        <span className="d20-pill">
                          {STAT_LABEL[choice.stat]} DC {choice.dc}
                        </span>
                        <span className="text-ember">
                          보정 {fmtSigned(mods.totalMod)} · 성공률 {chance}%
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="d20-pill">무판정</span>
                        <span className="text-ember">
                          {!affordable ? `${cost}G 부족` : cost > 0 ? `${cost}G 소비` : "확정 행동"}
                        </span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </>
      ) : null}

      {/* Rolled / Intervention Phase */}
      {run.phase === "rolled" && run.roll ? (
        <section className="panel gb-pop p-3.5" data-testid="roll-panel">
          <p className="text-[11px] font-black text-ember">
            {event.title} · {STAT_LABEL[run.roll.stat]} DC {run.roll.dc}
          </p>

          <div className="mt-2.5 flex items-center gap-3">
            <div className="d20-die" data-testid="d20-die">
              <small>D20</small>
              <strong>{run.roll.effectiveDie}</strong>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-lg font-black">
                {run.roll.isCrit
                  ? `대성공! (NAT ${run.roll.rawDie})`
                  : run.roll.isFumble
                    ? "대실패! (NAT 1)"
                    : run.roll.success
                      ? `성공! (합계 ${run.roll.total})`
                      : `실패 위기 (합계 ${run.roll.total} / DC ${run.roll.dc})`}
              </p>
              <p className="mt-1 text-xs font-bold text-dim">
                눈금 {run.roll.effectiveDie} {fmtSigned(run.roll.statMod)}(스탯)
                {run.roll.relicMod !== 0 ? ` ${fmtSigned(run.roll.relicMod)}(유물)` : ""}
                {run.roll.boostApplied > 0 ? ` +${run.roll.boostApplied}(보정)` : ""}
                {" = "}
                <b>{run.roll.total}</b>
              </p>
              {run.roll.floorApplied ? (
                <p className="mt-0.5 text-[11px] font-bold text-ember">
                  유물 보정: 눈금 {run.roll.rawDie} → {run.roll.effectiveDie}
                </p>
              ) : run.roll.fumbleGuarded ? (
                <p className="mt-0.5 text-[11px] font-bold text-ember">
                  네잎 필름 발동: 자연 1 → 2 (대실패 방어)
                </p>
              ) : null}
              {!run.roll.success && !run.roll.isFumble ? (
                <p className="mt-0.5 text-[11px] font-bold text-ember">
                  DC까지 {run.roll.dc - run.roll.total} 부족합니다.
                </p>
              ) : null}
              {run.roll.isFumble ? (
                <p className="mt-0.5 text-[11px] font-bold text-ember">
                  대실패는 보정 토큰이 통하지 않습니다. 리롤로 회피하세요!
                </p>
              ) : null}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              className="film-btn ghost min-h-[42px] text-xs"
              data-testid="reroll-btn"
              disabled={paused || run.rerolls <= 0}
              onClick={() => commit(rerollCheck(run), "tap")}
            >
              리롤 ({run.rerolls})
            </button>
            <button
              type="button"
              className="film-btn ghost min-h-[42px] text-xs"
              data-testid="boost-btn"
              disabled={paused || run.boosts <= 0 || run.roll.isFumble}
              onClick={() => commit(applyBoost(run), "score")}
            >
              보정 +{boostPower} ({run.boosts})
            </button>
          </div>

          <button
            type="button"
            className="film-btn mt-2 w-full"
            data-testid="confirm-roll-btn"
            disabled={paused}
            onClick={() => {
              const next = confirmRoll(run);
              if (next.phase === "gameover") commit(next, "fail");
              else if (next.phase === "victory") commit(next, "win");
              else if (next.lastResult?.success) commit(next, "score");
              else commit(next, "fail");
            }}
          >
            {run.roll.success ? "성공 결과 확정" : "실패 결과 확정"}
          </button>
        </section>
      ) : null}

      {/* Relic Pick Phase */}
      {run.phase === "relic-pick" ? (
        <section className="flex flex-col gap-2.5" data-testid="relic-pick">
          {run.lastResult ? (
            <div className="panel p-3">
              <p className="text-xs font-black text-ember">
                {run.lastResult.isCrit ? "대성공!" : "성공!"} · 유물 발견
              </p>
              <p className="mt-1 text-sm leading-6">{run.lastResult.log}</p>
            </div>
          ) : null}
          <p className="text-xs font-black">유물 1개를 선택하세요</p>
          {run.pendingRelicChoices.map((id) => {
            const relic = getRelic(id);
            if (!relic) return null;
            return (
              <button
                key={relic.id}
                type="button"
                className="d20-choice"
                data-testid="relic-option"
                disabled={paused}
                onClick={() => commit(pickRelic(run, relic.id), "score")}
              >
                <span className="text-sm font-black">{relic.name}</span>
                <span className="mt-1 block text-xs text-dim">{relic.description}</span>
              </button>
            );
          })}
        </section>
      ) : null}

      {/* Resolved Phase */}
      {run.phase === "resolved" && run.lastResult ? (
        <section className="panel gb-pop p-3.5" data-testid="resolved-panel">
          <p className="text-xs font-black text-ember">
            {run.lastResult.isCrit
              ? "대성공!"
              : run.lastResult.isFumble
                ? "대실패"
                : run.lastResult.success
                  ? "판정 성공"
                  : "판정 실패"}
          </p>
          <p className="mt-1.5 text-sm leading-6">{run.lastResult.log}</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs font-black">
            {run.lastResult.hpDelta !== 0 ? (
              <span className="d20-pill">HP {fmtSigned(run.lastResult.hpDelta)}</span>
            ) : null}
            {run.lastResult.goldDelta !== 0 ? (
              <span className="d20-pill">골드 {fmtSigned(run.lastResult.goldDelta)}G</span>
            ) : null}
            {run.lastResult.gainedRelicId ? (
              <span className="d20-pill">유물 · {getRelic(run.lastResult.gainedRelicId)?.name}</span>
            ) : null}
          </div>
          <button
            type="button"
            className="film-btn mt-3 w-full"
            data-testid="next-floor-btn"
            disabled={paused}
            onClick={() => commit(nextFloor(run), "tap")}
          >
            {event.isBoss && !run.lastResult.success
              ? "12층 보스에게 다시 도전"
              : run.floor + 1 === run.maxFloor
                ? "12층 최종 보스전으로"
                : `${run.floor + 1}층으로 이동`}
          </button>
        </section>
      ) : null}

      {/* Victory / Game Over */}
      {run.phase === "victory" || run.phase === "gameover" ? (
        <section className="panel gb-pop p-4" data-testid="end-panel">
          <p className="text-xs font-black text-ember">
            {run.phase === "victory" ? "DUNGEON CLEAR" : "RUN OVER"}
          </p>
          <h2 className="mt-1 text-2xl font-black">
            {run.phase === "victory" ? "12층 심연 돌파!" : `${run.floor}층에서 쓰러졌습니다`}
          </h2>
          {run.lastResult ? <p className="mt-2 text-sm leading-6">{run.lastResult.log}</p> : null}
          <div className="mt-3 grid grid-cols-2 gap-1.5 text-xs font-bold">
            <span className="d20-pill">직업 · {cls.name}</span>
            <span className="d20-pill">보유 골드 · {run.gold}G</span>
            <span className="d20-pill">성공 {run.successes}회 · 대성공 {run.crits}</span>
            <span className="d20-pill">유물 {relics.length}개</span>
          </div>
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              className="film-btn w-full"
              disabled={paused}
              onClick={() => restartWith(run.classId)}
            >
              {cls.name}(으)로 다시 도전
            </button>
            <button
              type="button"
              className="film-btn ghost w-full"
              disabled={paused}
              onClick={() => {
                setShowRelics(false);
                writeBlob("d20-dungeon", null);
                fx("tap");
              }}
            >
              직업 다시 고르기
            </button>
          </div>
        </section>
      ) : null}

      {/* Recent Log */}
      {run.history.length > 0 ? (
        <section className="panel p-2.5" aria-label="최근 기록">
          <p className="mb-1 text-[11px] font-black text-ember">최근 기록</p>
          <ul className="flex flex-col gap-1 text-[11px] leading-4 text-dim">
            {run.history.slice(0, 3).map((line, i) => (
              <li key={`${i}-${line}`}>{line}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <RulesSheet title="규칙" lines={RULES} />
    </div>
  );

  function restartWith(classId: ClassId) {
    setPreBoost(false);
    setShowRelics(false);
    commit(createRun(classId, nowMs() >>> 0), "tap");
  }
}
