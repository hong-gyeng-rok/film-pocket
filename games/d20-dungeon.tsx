"use client";

import { useEffect, useState } from "react";
import { RulesSheet } from "@/components/rules-sheet";
import { fx } from "@/lib/feedback";
import {
  ALL_ENDINGS,
  canAffordChoice,
  chooseOption,
  CLASSES,
  createRun,
  estimateSuccessChance,
  getBoostPower,
  getCheckModifiers,
  getClassDef,
  getEffectiveDc,
  getEvent,
  getRelic,
  nextFloor,
  ownedRelics,
  pickRelic,
} from "@/lib/d20-dungeon/engine";
import type { ClassId, DungeonBlob, DungeonRunState, RollState, StatKey } from "@/lib/d20-dungeon/types";
import { nowMs } from "@/lib/rng";
import { writeBlob } from "@/lib/storage";
import { useLatest } from "@/lib/use-latest";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

const RULES = [
  "전사·도적·마법사 중 하나를 골라 쓰러지거나 결말에 도달할 때까지 끝없이 내려가는 D20 던전입니다.",
  "리롤은 없습니다. 보정 토큰을 보유 중일 때 실패 직전이라면 굴림당 최대 1회 자동으로 보정(+3)이 발동해 판정을 뒤집습니다.",
  "자연 20은 대성공(무조건 성공 + HP/골드/보정 +1), 자연 1은 대실패(추가 피해 HP -1, 보정 불가)입니다.",
  "4개 층마다 보정 +1이 자동 회복되며, 유물과 선택지를 통해 확률과 리스크를 빌드할 수 있습니다.",
];

const STAT_LABEL: Record<StatKey, string> = {
  STR: "STR",
  DEX: "DEX",
  INT: "INT",
  NONE: "무판정",
};

const EMPTY_BLOB: DungeonBlob = { v: 2, run: null, endings: [] };

function readDungeonBlob(value: unknown): DungeonBlob {
  if (!value || typeof value !== "object") return EMPTY_BLOB;
  const candidate = value as Partial<DungeonBlob>;
  if (candidate.v !== 2) return EMPTY_BLOB;
  const endings = Array.isArray(candidate.endings)
    ? candidate.endings.filter((id): id is string => typeof id === "string")
    : [];
  let run =
    candidate.run &&
    typeof candidate.run === "object" &&
    candidate.run.v === 2 &&
    typeof candidate.run.currentEventId === "string"
      ? candidate.run
      : null;
  if (run && (run.phase as string) === "rolled") {
    run = { ...run, phase: "encounter", roll: null };
  }
  return { v: 2, run, endings };
}

function fmtSigned(n: number) {
  return n >= 0 ? `+${n}` : `${n}`;
}

function RollSummary({ roll }: { roll: RollState }) {
  return (
    <div className="mb-3 flex items-center gap-3 border-2 border-accent p-2" data-testid="roll-summary">
      <div className="d20-die" data-testid="d20-die">
        <small>D20</small>
        <strong>{roll.effectiveDie}</strong>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-black text-ember">
          {STAT_LABEL[roll.stat]} DC {roll.dc} ·{" "}
          {roll.isCrit
            ? `대성공! (NAT ${roll.rawDie})`
            : roll.isFumble
              ? "대실패 (NAT 1)"
              : roll.success
                ? `성공 (합계 ${roll.total})`
                : `실패 (합계 ${roll.total})`}
        </p>
        <p className="mt-1 text-[11px] font-bold text-dim">
          눈금 {roll.effectiveDie} {fmtSigned(roll.statMod)}(스탯)
          {roll.relicMod !== 0 ? ` ${fmtSigned(roll.relicMod)}(유물)` : ""}
          {roll.boostApplied > 0 ? ` +${roll.boostApplied}(자동보정)` : ""}
          {" = "}
          <b>{roll.total}</b>
        </p>
        {roll.boostUsed ? (
          <p className="mt-0.5 text-[11px] font-black text-ember">
            자동 보정 +{roll.boostApplied} 발동으로 판정 성공!
          </p>
        ) : null}
        {roll.floorApplied ? (
          <p className="mt-0.5 text-[11px] font-bold text-ember">
            유물 보정: 눈금 {roll.rawDie} → {roll.effectiveDie}
          </p>
        ) : roll.fumbleGuarded ? (
          <p className="mt-0.5 text-[11px] font-bold text-ember">
            네잎 필름 발동: 자연 1 → 2 (대실패 방어)
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function D20DungeonGame({ paused, onScore }: GameProps) {
  const save = useSave();
  const blob = readDungeonBlob(save.blobs["d20-dungeon"]);
  const run = blob.run;
  const [showRelics, setShowRelics] = useState(false);
  const [showEndings, setShowEndings] = useState(false);
  const scoreRef = useLatest(onScore);

  useEffect(() => {
    if (!run) return;
    scoreRef.current(run.floor);
  }, [run, scoreRef]);

  const commitRun = (next: DungeonRunState | null, sound: "tap" | "score" | "win" | "fail" = "tap") => {
    const endingId = next?.ending?.id;
    const endings =
      endingId && !blob.endings.includes(endingId) ? [...blob.endings, endingId] : blob.endings;
    writeBlob("d20-dungeon", { v: 2, run: next, endings } satisfies DungeonBlob);
    fx(sound);
  };

  const endingDexPanel = showEndings ? (
    <section className="panel p-2.5" aria-label="엔딩 도감">
      <div className="mb-1.5 flex items-center justify-between text-xs font-black">
        <span>발견한 엔딩 ({blob.endings.length}/{ALL_ENDINGS.length})</span>
        <span className="text-dim">{Math.round((blob.endings.length / Math.max(1, ALL_ENDINGS.length)) * 100)}%</span>
      </div>
      <ul className="grid grid-cols-2 gap-1.5 text-xs">
        {ALL_ENDINGS.map((item, idx) => {
          const found = blob.endings.includes(item.id);
          return (
            <li
              key={item.id}
              className="border-2 border-accent p-1.5"
              style={{ opacity: found ? 1 : 0.55 }}
            >
              <p className="font-black">
                {String(idx + 1).padStart(2, "0")}. {found ? item.title : "???"}
              </p>
              <p className="text-[10px] text-dim">
                {found ? (item.tone === "HAPPY" ? "해피 엔딩" : "배드 엔딩") : "미발견"}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  ) : null;

  if (!run) {
    return (
      <div className="scroll-pad">
        <header className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-bold tracking-[0.16em] text-ember">ENDLESS D20 DUNGEON</p>
            <h2 className="mt-1 text-2xl font-black">직업을 고르세요</h2>
            <p className="mt-1 text-xs leading-5 text-dim">
              리롤 없이 자동 보정과 유물로 끝없는 던전을 탐색하세요.
            </p>
          </div>
          <button
            type="button"
            className="d20-mini-btn shrink-0"
            aria-expanded={showEndings}
            onClick={() => setShowEndings((open) => !open)}
          >
            엔딩 {blob.endings.length}/{ALL_ENDINGS.length}
          </button>
        </header>

        {endingDexPanel}

        <div className="flex flex-col gap-2.5">
          {CLASSES.map((cls) => (
            <button
              key={cls.id}
              type="button"
              className="d20-class-card"
              data-testid={`class-${cls.id}`}
              disabled={paused}
              onClick={() => {
                setShowRelics(false);
                setShowEndings(false);
                commitRun(createRun(cls.id, nowMs() >>> 0), "tap");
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
                <span className="d20-pill">자동보정 {cls.boosts}</span>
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

  return (
    <div className="scroll-pad">
      {/* Compact Portrait HUD */}
      <section className="panel p-2.5" aria-label="상태">
        <div className="flex items-center justify-between gap-2 text-xs font-black">
          <span>
            {run.floor}F{event.isBoss ? " · BOSS" : ""} · {cls.name}
          </span>
          <div className="flex items-center gap-1.5">
            <span>{run.gold}G</span>
            <button
              type="button"
              className="d20-mini-btn"
              aria-expanded={showRelics}
              onClick={() => {
                setShowRelics((open) => !open);
                setShowEndings(false);
              }}
            >
              유물 {relics.length}
            </button>
            <button
              type="button"
              className="d20-mini-btn"
              aria-expanded={showEndings}
              onClick={() => {
                setShowEndings((open) => !open);
                setShowRelics(false);
              }}
            >
              엔딩 {blob.endings.length}/{ALL_ENDINGS.length}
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
            자동보정(+{boostPower}) {run.boosts}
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

      {endingDexPanel}

      {/* Encounter Phase */}
      {run.phase === "encounter" ? (
        <>
          <article className="panel p-3.5" data-testid="encounter-card">
            <p className="text-[11px] font-black tracking-wider text-ember">
              {event.isBoss ? `GUARDIAN · ${run.floor}층` : `${run.floor}층 조우`}
            </p>
            <h2 className="mt-1 text-lg font-black">{event.title}</h2>
            <p className="mt-2 text-sm leading-6">{event.description}</p>
          </article>

          <div className="flex flex-col gap-2">
            {event.choices.map((choice) => {
              const affordable = canAffordChoice(run, choice);
              const dc = getEffectiveDc(run.floor, choice);
              const mods = getCheckModifiers(run, choice.stat, dc);
              const baseChance = estimateSuccessChance(run, choice, false);
              const boostedChance = run.boosts > 0 ? estimateSuccessChance(run, choice, true) : baseChance;
              const isCheck = choice.stat !== "NONE";
              const cost =
                !isCheck && (choice.onSuccess.goldDelta ?? 0) < 0
                  ? Math.abs(choice.onSuccess.goldDelta ?? 0)
                  : 0;

              return (
                <button
                  key={choice.id}
                  type="button"
                  className="d20-choice"
                  data-testid="d20-choice"
                  disabled={paused || !affordable}
                  onClick={() => {
                    const next = chooseOption(run, choice.id);
                    if (next.phase === "gameover") commitRun(next, "fail");
                    else if (next.phase === "ending") {
                      commitRun(next, next.ending?.tone === "HAPPY" ? "win" : "fail");
                    } else if (next.phase === "relic-pick" || next.lastResult?.success) {
                      commitRun(next, "score");
                    } else commitRun(next, "fail");
                  }}
                >
                  <span className="text-left text-sm font-black leading-snug">{choice.label}</span>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] font-bold">
                    {isCheck ? (
                      <>
                        <span className="d20-pill">
                          {STAT_LABEL[choice.stat]} DC {dc}
                        </span>
                        <span className="text-ember">
                          보정 {fmtSigned(mods.totalMod)} · {baseChance}%
                          {boostedChance > baseChance ? ` (자동 ${boostedChance}%)` : ""}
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

      {/* Relic Pick Phase */}
      {run.phase === "relic-pick" ? (
        <section className="flex flex-col gap-2.5" data-testid="relic-pick">
          {run.lastResult ? (
            <div className="panel gb-pop p-3">
              {run.lastResult.roll ? <RollSummary roll={run.lastResult.roll} /> : null}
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
                onClick={() => commitRun(pickRelic(run, relic.id), "score")}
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
          {run.lastResult.roll ? <RollSummary roll={run.lastResult.roll} /> : null}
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
            {run.lastResult.boostDelta !== 0 ? (
              <span className="d20-pill">보정 {fmtSigned(run.lastResult.boostDelta)}</span>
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
            onClick={() => commitRun(nextFloor(run), "tap")}
          >
            {(run.floor + 1) % 12 === 0
              ? `${run.floor + 1}층 수호자 방으로`
              : `${run.floor + 1}층으로 이동`}
          </button>
        </section>
      ) : null}

      {/* Ending / Game Over */}
      {run.phase === "ending" || run.phase === "gameover" ? (
        <section className="panel gb-pop p-4" data-testid="end-panel">
          {run.lastResult?.roll ? <RollSummary roll={run.lastResult.roll} /> : null}
          <p className="text-xs font-black text-ember">
            {run.phase === "gameover"
              ? "RUN OVER · 사망"
              : run.ending?.tone === "HAPPY"
                ? "HAPPY ENDING"
                : "BAD ENDING"}
          </p>
          <h2 className="mt-1 text-2xl font-black">
            {run.phase === "gameover"
              ? `${run.floor}층에서 쓰러졌습니다`
              : run.ending?.title ?? "원정 종료"}
          </h2>
          <p className="mt-2 text-sm leading-6">
            {run.phase === "ending" && run.ending
              ? run.ending.epilogue
              : run.lastResult?.log ?? ""}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-1.5 text-xs font-bold">
            <span className="d20-pill">도달 · {run.floor}층</span>
            <span className="d20-pill">직업 · {cls.name}</span>
            <span className="d20-pill">골드 · {run.gold}G</span>
            <span className="d20-pill">유물 {relics.length}개</span>
            <span className="d20-pill">성공 {run.successes} · 대성공 {run.crits}</span>
            <span className="d20-pill">엔딩 {blob.endings.length}/{ALL_ENDINGS.length}</span>
          </div>
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              className="film-btn w-full"
              disabled={paused}
              onClick={() => restartWith(run.classId)}
            >
              {cls.name}(으)로 새 원정
            </button>
            <button
              type="button"
              className="film-btn ghost w-full"
              disabled={paused}
              onClick={() => {
                setShowRelics(false);
                commitRun(null, "tap");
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
    setShowRelics(false);
    setShowEndings(false);
    commitRun(createRun(classId, nowMs() >>> 0), "tap");
  }
}
