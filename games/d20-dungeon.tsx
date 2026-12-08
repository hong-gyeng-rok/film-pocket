"use client";

import { useEffect, useState } from "react";
import { RulesSheet } from "@/components/rules-sheet";
import { fx } from "@/lib/feedback";
import {
  ABILITIES,
  abilityMod,
  ALL_ENDINGS,
  applyLevelUp,
  canAffordChoice,
  castCureWounds,
  chooseOption,
  CLASSES,
  createRun,
  estimateSuccessChance,
  getAvailableChoices,
  getBoostPower,
  getCheckModifiers,
  getClassDef,
  getEffectiveDc,
  getEvent,
  getRelic,
  getRollMode,
  nextFloor,
  ownedRelics,
  pickRelic,
  proficiencyBonus,
  resolveCheckKind,
  shortRestHealAmount,
  takeShortRest,
  toggleFocusAdvantage,
} from "@/lib/d20-dungeon/engine";
import type {
  AbilityKey,
  CheckKind,
  ClassId,
  ConditionId,
  DungeonBlob,
  DungeonRunState,
  EncounterTag,
  RollState,
} from "@/lib/d20-dungeon/types";
import { nowMs } from "@/lib/rng";
import { writeBlob } from "@/lib/storage";
import { useLatest } from "@/lib/use-latest";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

const RULES = [
  "D&D 5e 규칙 기반의 끝없는 D20 던전입니다. 6대 능력치(STR/DEX/CON/INT/WIS/CHA) 수정치와 숙련 보너스로 판정합니다.",
  "유리(Advantage)는 2d20 중 높은 값, 불리(Disadvantage)는 낮은 값을 택하며, 둘이 겹치면 상쇄됩니다. 판정 전 슬롯/기교를 집중해 유리를 켤 수 있습니다.",
  "리롤은 없습니다. 영감(자동보정) 토큰이 있으면 실패 직전 굴림당 최대 1회 자동 발동해 판정을 뒤집습니다.",
  "히트 다이스로 짧은 휴식을 취해 HP·슬롯을 회복하고 탈진을 풀 수 있습니다. HP가 0이 되면 죽음 내성(DC 10)으로 기적 생환을 노립니다.",
  "경험치를 모아 레벨업하면 능력치(+2) 또는 강인함 재주를 골라 빌드를 완성합니다.",
];

const ABILITY_NAME: Record<AbilityKey, string> = {
  STR: "근력",
  DEX: "민첩",
  CON: "건강",
  INT: "지능",
  WIS: "지혜",
  CHA: "매력",
};

const CHECK_KIND_LABEL: Record<CheckKind, string> = {
  check: "판정",
  save: "내성",
  combat: "전투",
  none: "무판정",
};

const TAG_LABEL: Record<EncounterTag, string> = {
  combat: "전투",
  trap: "함정",
  arcane: "비전",
  undead: "언데드",
  social: "교섭",
  wild: "야생",
  merchant: "상점",
  rest: "휴식",
};

const CONDITION_LABEL: Record<ConditionId, string> = {
  blessed: "축복(유리)",
  poisoned: "중독(불리)",
  exhausted: "탈진(-1)",
};

const EMPTY_BLOB: DungeonBlob = { v: 3, run: null, endings: [] };

function readDungeonBlob(value: unknown): DungeonBlob {
  if (!value || typeof value !== "object") return EMPTY_BLOB;
  const candidate = value as Partial<DungeonBlob> & { v?: number };
  const endings = Array.isArray(candidate.endings)
    ? candidate.endings.filter((id): id is string => typeof id === "string")
    : [];
  if (candidate.v !== 3) {
    // Preserve discovered endings from earlier versions while starting a fresh v3 D&D run
    return { v: 3, run: null, endings };
  }
  const run =
    candidate.run &&
    typeof candidate.run === "object" &&
    candidate.run.v === 3 &&
    typeof candidate.run.currentEventId === "string"
      ? candidate.run
      : null;
  return { v: 3, run, endings };
}

function fmtSigned(n: number) {
  return n >= 0 ? `+${n}` : `${n}`;
}

function RollSummary({ roll }: { roll: RollState }) {
  const modeText =
    roll.mode === "advantage"
      ? `유리 [${roll.dice.join(", ")}→${roll.rawDie}]`
      : roll.mode === "disadvantage"
        ? `불리 [${roll.dice.join(", ")}→${roll.rawDie}]`
        : "";
  return (
    <div className="mb-3 flex items-center gap-3 border-2 border-accent p-2" data-testid="roll-summary">
      <div className="d20-die" data-testid="d20-die">
        <small>{roll.mode === "advantage" ? "ADV" : roll.mode === "disadvantage" ? "DIS" : "D20"}</small>
        <strong>{roll.effectiveDie}</strong>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-black text-ember">
          {roll.stat} {CHECK_KIND_LABEL[roll.checkKind]} DC {roll.dc} ·{" "}
          {roll.isCrit
            ? `대성공! (NAT ${roll.rawDie})`
            : roll.isFumble
              ? "대실패 (NAT 1)"
              : roll.success
                ? `성공 (합계 ${roll.total})`
                : `실패 (합계 ${roll.total})`}
        </p>
        {modeText ? <p className="mt-0.5 text-[11px] font-black">{modeText}</p> : null}
        <p className="mt-1 text-[11px] font-bold text-dim">
          눈금 {roll.effectiveDie} {fmtSigned(roll.abilityMod)}(능력)
          {roll.proficiencyBonus > 0 ? ` +${roll.proficiencyBonus}(숙련)` : ""}
          {roll.classMod !== 0 ? ` ${fmtSigned(roll.classMod)}(특성)` : ""}
          {roll.relicMod !== 0 ? ` ${fmtSigned(roll.relicMod)}(유물)` : ""}
          {roll.conditionMod !== 0 ? ` ${fmtSigned(roll.conditionMod)}(탈진)` : ""}
          {roll.boostApplied > 0 ? ` +${roll.boostApplied}(영감)` : ""}
          {" = "}
          <b>{roll.total}</b>
        </p>
        {roll.boostUsed ? (
          <p className="mt-0.5 text-[11px] font-black text-ember">
            영감 자동 보정 +{roll.boostApplied} 발동으로 판정 역전!
          </p>
        ) : null}
        {roll.floorApplied ? (
          <p className="mt-0.5 text-[11px] font-bold text-ember">
            운명 주사위 보정: 눈금 {roll.rawDie} → {roll.effectiveDie}
          </p>
        ) : roll.fumbleGuarded ? (
          <p className="mt-0.5 text-[11px] font-bold text-ember">
            행운 부적 발동: 자연 1 → 2 (대실패 방어)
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
    writeBlob("d20-dungeon", { v: 3, run: next, endings } satisfies DungeonBlob);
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
            <p className="text-xs font-bold tracking-[0.16em] text-ember">D&amp;D 5E · ENDLESS D20</p>
            <h2 className="mt-1 text-2xl font-black">클래스를 고르세요</h2>
            <p className="mt-1 text-xs leading-5 text-dim">
              6대 능력치·숙련·유리/불리·짧은 휴식·죽음 내성으로 끝없는 던전에 도전하세요.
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
                <span className="text-base font-black">
                  {cls.name} <span className="text-xs font-bold text-dim">{cls.english}</span>
                </span>
                <span className="text-xs font-bold text-ember">
                  HP {cls.maxHp} (d{cls.hitDie}) · {cls.gold}G
                </span>
              </div>
              <p className="mt-1 text-xs text-dim">{cls.summary}</p>
              <p className="mt-1 text-[11px] font-black text-ember">
                특성 · {cls.featureName}: {cls.featureText}
              </p>
              <div className="mt-2 flex flex-wrap gap-1 text-[10px] font-bold">
                {ABILITIES.map((ab) => {
                  const prof = cls.proficiencies.includes(ab);
                  const mod = abilityMod(cls.scores[ab]);
                  return (
                    <span key={ab} className="d20-pill">
                      {prof ? "★" : ""}
                      {ab} {fmtSigned(mod)}
                    </span>
                  );
                })}
                <span className="d20-pill">{cls.slotLabel} {cls.maxSlots}</span>
                <span className="d20-pill">영감 {cls.boosts}</span>
                {cls.startRelics > 0 ? <span className="d20-pill">유물 +{cls.startRelics}</span> : null}
              </div>
            </button>
          ))}
        </div>

        <RulesSheet title="D&D 5e 규칙" lines={RULES} />
      </div>
    );
  }

  const cls = getClassDef(run.classId);
  const event = getEvent(run.currentEventId);
  const choices = getAvailableChoices(run, event);
  const relics = ownedRelics(run);
  const boostPower = getBoostPower(run);
  const prof = proficiencyBonus(run.level);
  const hpPct = Math.max(0, Math.min(100, Math.round((run.hp / Math.max(1, run.maxHp)) * 100)));
  const xpPct = Math.max(0, Math.min(100, Math.round((run.xp / Math.max(1, run.nextLevelXp)) * 100)));
  const restHeal = shortRestHealAmount(run);
  const canRest = (run.phase === "encounter" || run.phase === "resolved") && run.hitDice > 0;
  const canHealSpell =
    cls.canCastHeal &&
    (run.phase === "encounter" || run.phase === "resolved") &&
    run.slots > 0 &&
    (run.hp < run.maxHp || run.conditions.includes("poisoned"));

  return (
    <div className="scroll-pad">
      {/* Compact D&D 5e Character Sheet HUD */}
      <section className="panel p-2.5" aria-label="캐릭터 시트">
        <div className="flex items-center justify-between gap-2 text-xs font-black">
          <span>
            {run.floor}F{event.isBoss ? " · BOSS" : ""} · Lv.{run.level} {cls.name} (숙련 +{prof})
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
          <span className="text-[10px] font-bold text-dim">XP {xpPct}%</span>
        </div>

        <div className="mt-2 grid grid-cols-6 gap-1 text-center text-[10px] font-bold">
          {ABILITIES.map((ab) => {
            const isProf = cls.proficiencies.includes(ab);
            const mod = abilityMod(run.scores[ab]);
            return (
              <div
                key={ab}
                className="border border-accent px-0.5 py-0.5"
                style={isProf ? { background: "var(--dmg-soft)" } : undefined}
              >
                <span className="block text-[9px] text-dim">
                  {isProf ? "★" : ""}
                  {ab}
                </span>
                <span className="block text-[11px] font-black">{fmtSigned(mod)}</span>
              </div>
            );
          })}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold">
          <span>
            HD(d{cls.hitDie}) {run.hitDice}/{run.maxHitDice} · {cls.slotLabel} {run.slots}/{run.maxSlots} · 죽음내성 {run.deathSavesLeft}
          </span>
          <span className="text-ember">영감(+{boostPower}) {run.boosts}</span>
        </div>

        {run.conditions.length > 0 ? (
          <div className="mt-1.5 flex flex-wrap gap-1 text-[10px] font-black">
            {run.conditions.map((cond) => (
              <span key={cond} className="d20-pill">
                상태 · {CONDITION_LABEL[cond]}
              </span>
            ))}
          </div>
        ) : null}

        {/* Tactical D&D 5e Action Strip */}
        {(run.phase === "encounter" || run.phase === "resolved") ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {run.phase === "encounter" ? (
              <button
                type="button"
                className="d20-mini-btn"
                style={
                  run.focusArmed
                    ? { background: "var(--dmg-ink)", color: "var(--dmg-lcd)" }
                    : undefined
                }
                disabled={paused || run.slots <= 0}
                onClick={() => commitRun(toggleFocusAdvantage(run), "tap")}
              >
                {run.focusArmed ? `✓ ${cls.slotLabel} 집중 중 (유리 2d20↑)` : `${cls.slotLabel} 집중 → 유리 (${run.slots})`}
              </button>
            ) : null}
            <button
              type="button"
              className="d20-mini-btn"
              disabled={paused || !canRest}
              onClick={() => commitRun(takeShortRest(run), "score")}
            >
              짧은 휴식 (HD-1 · HP+{restHeal})
            </button>
            {cls.canCastHeal ? (
              <button
                type="button"
                className="d20-mini-btn"
                disabled={paused || !canHealSpell}
                onClick={() => commitRun(castCureWounds(run), "score")}
              >
                상처 치유 ({cls.slotLabel}-1)
              </button>
            ) : null}
          </div>
        ) : null}
      </section>

      {showRelics ? (
        <section className="panel p-2.5" aria-label="보유 유물">
          <p className="mb-1.5 text-xs font-black">보유 마법 유물 ({relics.length})</p>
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
            <div className="flex flex-wrap items-center justify-between gap-1">
              <p className="text-[11px] font-black tracking-wider text-ember">
                {event.isBoss ? `GUARDIAN · ${run.floor}층` : `${run.floor}층 조우`}
              </p>
              {event.tags && event.tags.length > 0 ? (
                <div className="flex flex-wrap gap-1 text-[10px] font-bold">
                  {event.tags.map((tag) => (
                    <span key={tag} className="d20-pill">{TAG_LABEL[tag]}</span>
                  ))}
                </div>
              ) : null}
            </div>
            <h2 className="mt-1 text-lg font-black">{event.title}</h2>
            <p className="mt-2 text-sm leading-6">{event.description}</p>
          </article>

          <div className="flex flex-col gap-2">
            {choices.map((choice) => {
              const affordable = canAffordChoice(run, choice);
              const dc = getEffectiveDc(run.floor, choice);
              const kind = resolveCheckKind(choice);
              const mode = getRollMode(run, event, choice);
              const mods = getCheckModifiers(run, choice.stat, dc, kind);
              const baseChance = estimateSuccessChance(run, event, choice, false);
              const boostedChance = run.boosts > 0 ? estimateSuccessChance(run, event, choice, true) : baseChance;
              const isCheck = choice.stat !== "NONE";
              const cost =
                !isCheck && (choice.onSuccess.goldDelta ?? 0) < 0
                  ? Math.abs(choice.onSuccess.goldDelta ?? 0)
                  : 0;
              const classTag = choice.requiredClasses
                ? `[${choice.requiredClasses.map((id) => getClassDef(id).name).join("/")}] `
                : "";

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
                    } else if (next.phase === "relic-pick" || next.phase === "level-up" || next.lastResult?.success) {
                      commitRun(next, "score");
                    } else commitRun(next, "fail");
                  }}
                >
                  <span className="text-left text-sm font-black leading-snug">
                    {classTag}
                    {choice.label}
                  </span>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] font-bold">
                    {isCheck ? (
                      <>
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="d20-pill">
                            {mods.isProficient ? "★" : ""}
                            {choice.stat} {CHECK_KIND_LABEL[kind]} DC {dc}
                          </span>
                          {mode === "advantage" ? <span className="d20-pill">유리 2d20↑</span> : null}
                          {mode === "disadvantage" ? <span className="d20-pill">불리 2d20↓</span> : null}
                        </div>
                        <span className="text-ember">
                          보정 {fmtSigned(mods.totalMod)} · {baseChance}%
                          {boostedChance > baseChance ? ` (영감 ${boostedChance}%)` : ""}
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
                {run.lastResult.isCrit ? "대성공!" : "성공!"} · 마법 유물 발견
              </p>
              <p className="mt-1 text-sm leading-6">{run.lastResult.log}</p>
            </div>
          ) : null}
          <p className="text-xs font-black">마법 유물 1개를 선택하세요</p>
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

      {/* Level-Up ASI Phase (D&D 5e Ability Score Improvement / Feat) */}
      {run.phase === "level-up" ? (
        <section className="flex flex-col gap-2" data-testid="level-up-panel">
          {run.lastResult ? (
            <div className="panel gb-pop p-3">
              {run.lastResult.roll ? <RollSummary roll={run.lastResult.roll} /> : null}
              <p className="text-xs font-black text-ember">LEVEL UP! → Lv.{run.level + 1}</p>
              <p className="mt-1 text-sm leading-6">{run.lastResult.log}</p>
            </div>
          ) : null}
          <p className="text-xs font-black">
            능력치 상승(ASI) 또는 재주를 선택하세요 (기본 HP·다이스·슬롯 자동 상승)
          </p>
          <div className="grid grid-cols-2 gap-2">
            {ABILITIES.map((ab) => {
              const cur = run.scores[ab];
              const nextScore = Math.min(20, cur + 2);
              const maxed = cur >= 20;
              return (
                <button
                  key={ab}
                  type="button"
                  className="d20-choice"
                  disabled={paused || maxed}
                  onClick={() => commitRun(applyLevelUp(run, ab), "win")}
                >
                  <span className="text-sm font-black">
                    {ab} {ABILITY_NAME[ab]} +2
                  </span>
                  <span className="mt-1 text-[11px] font-bold text-dim">
                    {maxed
                      ? "최대치 (20)"
                      : `${cur}(${fmtSigned(abilityMod(cur))}) → ${nextScore}(${fmtSigned(abilityMod(nextScore))})`}
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="d20-choice"
            disabled={paused}
            onClick={() => commitRun(applyLevelUp(run, "TOUGH"), "win")}
          >
            <span className="text-sm font-black">재주 · 강인함 (Tough)</span>
            <span className="mt-1 text-[11px] font-bold text-dim">
              최대 HP +6 추가 · 최대 히트 다이스 +1 및 즉시 회복
            </span>
          </button>
        </section>
      ) : null}

      {/* Resolved Phase */}
      {run.phase === "resolved" && run.lastResult ? (
        <section className="panel gb-pop p-3.5" data-testid="resolved-panel">
          {run.lastResult.roll ? <RollSummary roll={run.lastResult.roll} /> : null}
          {run.lastResult.deathSave ? (
            <p className="mb-2 border-2 border-accent p-2 text-xs font-black text-ember">
              죽음 내성(DC 10): 주사위 {run.lastResult.deathSave.die} →{" "}
              {run.lastResult.deathSave.saved
                ? `기적 생환! (HP ${run.lastResult.deathSave.healedTo})`
                : "실패"}
            </p>
          ) : null}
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
              <span className="d20-pill">영감 {fmtSigned(run.lastResult.boostDelta)}</span>
            ) : null}
            {run.lastResult.xpDelta > 0 ? (
              <span className="d20-pill">XP +{run.lastResult.xpDelta}</span>
            ) : null}
            {run.lastResult.gainedRelicId ? (
              <span className="d20-pill">유물 · {getRelic(run.lastResult.gainedRelicId)?.name}</span>
            ) : null}
            {run.lastResult.leveledUpTo ? (
              <span className="d20-pill">Lv.{run.lastResult.leveledUpTo} 달성</span>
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
          {run.lastResult?.deathSave ? (
            <p className="mb-2 border-2 border-accent p-2 text-xs font-black text-ember">
              죽음 내성(DC 10): 주사위 {run.lastResult.deathSave.die} · 실패
            </p>
          ) : null}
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
            <span className="d20-pill">도달 · {run.floor}층 (Lv.{run.level})</span>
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
              클래스 다시 고르기
            </button>
          </div>
        </section>
      ) : null}

      {/* Recent Log */}
      {run.history.length > 0 ? (
        <section className="panel p-2.5" aria-label="최근 기록">
          <p className="mb-1 text-[11px] font-black text-ember">모험 일지</p>
          <ul className="flex flex-col gap-1 text-[11px] leading-4 text-dim">
            {run.history.slice(0, 4).map((line, i) => (
              <li key={`${i}-${line}`}>{line}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <RulesSheet title="D&D 5e 규칙" lines={RULES} />
    </div>
  );

  function restartWith(classId: ClassId) {
    setShowRelics(false);
    setShowEndings(false);
    commitRun(createRun(classId, nowMs() >>> 0), "tap");
  }
}
