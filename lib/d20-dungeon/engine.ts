/** Data-driven D20 roguelike text dungeon engine (12 floors, portrait-first). */

import { clamp, shuffleWithSeed, stepSeed } from "@/lib/rng";
import rawEvents from "./data/events.json";
import rawRelics from "./data/relics.json";
import type {
  ChoiceOption,
  ClassDef,
  ClassId,
  DungeonEvent,
  DungeonRunState,
  RelicDef,
  RollState,
  StatKey,
} from "./types";

export const MAX_FLOOR = 12;
export const BASE_BOOST = 3;

export const EVENTS: readonly DungeonEvent[] = rawEvents as DungeonEvent[];
export const RELICS: readonly RelicDef[] = rawRelics as RelicDef[];

const EVENT_BY_ID = new Map(EVENTS.map((item) => [item.id, item]));
const RELIC_BY_ID = new Map(RELICS.map((item) => [item.id, item]));

export const CLASSES: readonly ClassDef[] = [
  {
    id: "WARRIOR",
    name: "전사",
    summary: "높은 HP와 STR 우세. 정면 돌파에 강합니다.",
    maxHp: 30,
    stats: { STR: 4, DEX: 1, INT: 0 },
    rerolls: 2,
    boosts: 2,
    gold: 20,
    startRelics: 0,
  },
  {
    id: "ROGUE",
    name: "도적",
    summary: "DEX 우세 + 리롤·보정 토큰 최다 보유.",
    maxHp: 24,
    stats: { STR: 1, DEX: 4, INT: 1 },
    rerolls: 4,
    boosts: 3,
    gold: 30,
    startRelics: 0,
  },
  {
    id: "MAGE",
    name: "마법사",
    summary: "INT 우세 + 시작 유물 1개 보유.",
    maxHp: 22,
    stats: { STR: 0, DEX: 1, INT: 4 },
    rerolls: 2,
    boosts: 2,
    gold: 25,
    startRelics: 1,
  },
];

const CLASS_BY_ID = new Map(CLASSES.map((item) => [item.id, item]));

export function getClassDef(id: ClassId): ClassDef {
  return CLASS_BY_ID.get(id) ?? CLASSES[0];
}

export function getEvent(id: string): DungeonEvent {
  return EVENT_BY_ID.get(id) ?? EVENTS[0];
}

export function getRelic(id: string): RelicDef | undefined {
  return RELIC_BY_ID.get(id);
}

export function ownedRelics(state: DungeonRunState): RelicDef[] {
  return state.relics.map((id) => RELIC_BY_ID.get(id)).filter((item): item is RelicDef => Boolean(item));
}

export function getBoostPower(state: DungeonRunState): number {
  let bonus = 0;
  for (const relic of ownedRelics(state)) {
    if (relic.effectType === "boost_power") bonus += relic.value ?? 2;
  }
  return BASE_BOOST + bonus;
}

export function getCheckModifiers(state: DungeonRunState, stat: StatKey, dc: number) {
  if (stat === "NONE") {
    return { statMod: 0, relicMod: 0, totalMod: 0, critMin: 20, rollFloor: 1, hasFumbleGuard: false };
  }
  const statMod = state.stats[stat];
  let relicMod = 0;
  let critMin = 20;
  let rollFloor = 1;
  let hasFumbleGuard = false;

  for (const relic of ownedRelics(state)) {
    const val = relic.value ?? 0;
    if (relic.effectType === "stat_bonus_str" && stat === "STR") relicMod += val;
    else if (relic.effectType === "stat_bonus_dex" && stat === "DEX") relicMod += val;
    else if (relic.effectType === "stat_bonus_int" && stat === "INT") relicMod += val;
    else if (relic.effectType === "high_dc_bonus" && dc >= 14) relicMod += val;
    else if (relic.effectType === "gold_mod" && val > 0) relicMod += Math.min(3, Math.floor(state.gold / val));
    else if (relic.effectType === "crit_range" && val > 0) critMin = Math.min(critMin, val);
    else if (relic.effectType === "roll_floor" && val > 1) rollFloor = Math.max(rollFloor, val);
    else if (relic.effectType === "fumble_guard") hasFumbleGuard = true;
  }

  return {
    statMod,
    relicMod,
    totalMod: statMod + relicMod,
    critMin,
    rollFloor,
    hasFumbleGuard,
  };
}

function evaluateDie(
  state: DungeonRunState,
  choice: ChoiceOption,
  rawDie: number,
  boostApplied: number,
  boostCount: number,
  rerollUsed: number,
): RollState {
  const mods = getCheckModifiers(state, choice.stat, choice.dc);
  let effectiveDie = rawDie;
  let floorApplied = false;
  let fumbleGuarded = false;

  if (rawDie === 1 && mods.hasFumbleGuard && mods.rollFloor <= 1) {
    effectiveDie = 2;
    fumbleGuarded = true;
  }
  if (effectiveDie < mods.rollFloor) {
    effectiveDie = mods.rollFloor;
    floorApplied = true;
  }

  const isCrit = rawDie >= mods.critMin;
  const isFumble = effectiveDie === 1;
  const total = effectiveDie + mods.statMod + mods.relicMod + boostApplied;
  const success = isCrit ? true : isFumble ? false : total >= choice.dc;

  return {
    choiceId: choice.id,
    stat: choice.stat,
    dc: choice.dc,
    rawDie,
    effectiveDie,
    statMod: mods.statMod,
    relicMod: mods.relicMod,
    boostApplied,
    boostCount,
    total,
    isCrit,
    isFumble,
    success,
    floorApplied,
    fumbleGuarded,
    rerollUsed,
  };
}

/** Exact success probability (0..100) across 1d20 given current stats & active relics. */
export function estimateSuccessChance(state: DungeonRunState, choice: ChoiceOption): number {
  if (choice.stat === "NONE") return 100;
  let wins = 0;
  for (let face = 1; face <= 20; face += 1) {
    if (evaluateDie(state, choice, face, 0, 0, 0).success) wins += 1;
  }
  return Math.round((wins / 20) * 100);
}

export function canAffordChoice(state: DungeonRunState, choice: ChoiceOption): boolean {
  if (choice.stat !== "NONE") return true;
  const cost = choice.onSuccess.goldDelta ?? 0;
  return cost >= 0 || state.gold >= Math.abs(cost);
}

function applyRelicAcquire(state: DungeonRunState, relicId: string) {
  if (state.relics.includes(relicId)) return;
  state.relics.push(relicId);
  const relic = RELIC_BY_ID.get(relicId);
  if (!relic) return;
  if (relic.effectType === "max_hp_bonus") {
    const gain = relic.value ?? 6;
    state.maxHp += gain;
    state.hp = Math.min(state.maxHp, state.hp + gain);
  } else if (relic.effectType === "reroll_spool") {
    state.rerolls += relic.value ?? 2;
  }
}

export function createRun(classId: ClassId, seed: number): DungeonRunState {
  const cls = getClassDef(classId);
  const regular = EVENTS.filter((ev) => !ev.isBoss);
  const bosses = EVENTS.filter((ev) => ev.isBoss);
  const shuffledEvents = shuffleWithSeed(regular, seed >>> 0);
  let cursor = shuffledEvents.seed;

  const boss = bosses[0] ?? regular[regular.length - 1];
  const eventQueue = [
    ...shuffledEvents.items.slice(0, MAX_FLOOR - 1).map((ev) => ev.id),
    boss.id,
  ];

  const state: DungeonRunState = {
    v: 1,
    seed: cursor,
    classId: cls.id,
    floor: 1,
    maxFloor: MAX_FLOOR,
    hp: cls.maxHp,
    maxHp: cls.maxHp,
    gold: cls.gold,
    stats: { ...cls.stats },
    rerolls: cls.rerolls,
    boosts: cls.boosts,
    relics: [],
    eventQueue,
    currentEventId: eventQueue[0],
    phase: "encounter",
    roll: null,
    pendingRelicChoices: [],
    lastResult: null,
    history: [`${cls.name}(으)로 12층 던전에 입장했습니다.`],
    clearedFloors: 0,
    successes: 0,
    crits: 0,
  };

  if (cls.startRelics > 0) {
    const shuffledRelics = shuffleWithSeed(RELICS, cursor ^ 0x9e3779b9);
    cursor = shuffledRelics.seed;
    state.seed = cursor;
    for (const relic of shuffledRelics.items.slice(0, cls.startRelics)) {
      applyRelicAcquire(state, relic.id);
      state.history.unshift(`시작 유물 획득: ${relic.name}`);
    }
  }

  return state;
}

function rollD20(seed: number) {
  const next = stepSeed(seed);
  return { die: Math.floor(next.value * 20) + 1, seed: next.seed };
}

export function chooseOption(state: DungeonRunState, choiceId: string, preBoost = false): DungeonRunState {
  if (state.phase !== "encounter") return state;
  const event = getEvent(state.currentEventId);
  const choice = event.choices.find((item) => item.id === choiceId);
  if (!choice || !canAffordChoice(state, choice)) return state;

  const next = structuredClone(state);

  if (choice.stat === "NONE") {
    return finalizeOutcome(next, event, choice, true, false, false);
  }

  let boostApplied = 0;
  let boostCount = 0;
  if (preBoost && next.boosts > 0) {
    next.boosts -= 1;
    boostApplied = getBoostPower(next);
    boostCount = 1;
  }

  const rolled = rollD20(next.seed);
  next.seed = rolled.seed;
  next.roll = evaluateDie(next, choice, rolled.die, boostApplied, boostCount, 0);
  next.phase = "rolled";
  return next;
}

export function rerollCheck(state: DungeonRunState): DungeonRunState {
  if (state.phase !== "rolled" || !state.roll || state.rerolls <= 0) return state;
  const event = getEvent(state.currentEventId);
  const choice = event.choices.find((item) => item.id === state.roll?.choiceId);
  if (!choice) return state;

  const next = structuredClone(state);
  next.rerolls -= 1;
  const rolled = rollD20(next.seed);
  next.seed = rolled.seed;
  const prev = next.roll!;
  next.roll = evaluateDie(next, choice, rolled.die, prev.boostApplied, prev.boostCount, prev.rerollUsed + 1);
  return next;
}

export function applyBoost(state: DungeonRunState): DungeonRunState {
  if (state.phase !== "rolled" || !state.roll || state.boosts <= 0) return state;
  if (state.roll.isFumble) return state;
  const event = getEvent(state.currentEventId);
  const choice = event.choices.find((item) => item.id === state.roll?.choiceId);
  if (!choice) return state;

  const next = structuredClone(state);
  next.boosts -= 1;
  const power = getBoostPower(next);
  const prev = next.roll!;
  next.roll = evaluateDie(
    next,
    choice,
    prev.rawDie,
    prev.boostApplied + power,
    prev.boostCount + 1,
    prev.rerollUsed,
  );
  return next;
}

export function confirmRoll(state: DungeonRunState): DungeonRunState {
  if (state.phase !== "rolled" || !state.roll) return state;
  const event = getEvent(state.currentEventId);
  const choice = event.choices.find((item) => item.id === state.roll?.choiceId);
  if (!choice) return state;

  const next = structuredClone(state);
  const { success, isCrit, isFumble } = next.roll!;
  next.roll = null;
  return finalizeOutcome(next, event, choice, success, isCrit, isFumble);
}

function finalizeOutcome(
  state: DungeonRunState,
  event: DungeonEvent,
  choice: ChoiceOption,
  success: boolean,
  isCrit: boolean,
  isFumble: boolean,
): DungeonRunState {
  const outcome = success ? choice.onSuccess : choice.onFailure;
  let hpDelta = outcome.hpDelta ?? 0;
  let goldDelta = outcome.goldDelta ?? 0;
  const notes: string[] = [];

  if (success && choice.stat !== "NONE") {
    state.successes += 1;
    if (isCrit) {
      state.crits += 1;
      hpDelta += 2;
      goldDelta += 10;
      notes.push("대성공 보너스 HP +2 · +10G");
    }
    for (const relic of ownedRelics(state)) {
      if (relic.effectType === "heal_on_success") {
        hpDelta += relic.value ?? 2;
      } else if (relic.effectType === "gold_on_success") {
        goldDelta += relic.value ?? 12;
      }
    }
  } else if (!success && choice.stat !== "NONE") {
    if (isFumble) {
      hpDelta -= 2;
      notes.push("대실패 추가 피해 HP -2");
    }
    if (hpDelta < 0) {
      let reduce = 0;
      for (const relic of ownedRelics(state)) {
        if (relic.effectType === "damage_reduce") reduce += relic.value ?? 2;
      }
      if (reduce > 0) {
        hpDelta = Math.min(-1, hpDelta + reduce);
      }
    }
  }

  const prevHp = state.hp;
  state.hp = clamp(state.hp + hpDelta, 0, state.maxHp);
  const actualHpDelta = state.hp - prevHp;

  const prevGold = state.gold;
  state.gold = Math.max(0, state.gold + goldDelta);
  const actualGoldDelta = state.gold - prevGold;

  const fullLog = notes.length > 0 ? `${outcome.log} (${notes.join(", ")})` : outcome.log;
  state.lastResult = {
    floor: state.floor,
    eventTitle: event.title,
    choiceLabel: choice.label,
    success,
    isCrit,
    isFumble,
    hpDelta: actualHpDelta,
    goldDelta: actualGoldDelta,
    log: fullLog,
  };
  state.history = [`${state.floor}F ${event.title}: ${fullLog}`, ...state.history].slice(0, 8);

  if (state.hp <= 0) {
    state.phase = "gameover";
    return state;
  }

  if (event.isBoss && success) {
    state.clearedFloors = state.maxFloor;
    state.phase = "victory";
    return state;
  }

  if (success && outcome.relicDrop) {
    const pool = RELICS.filter((item) => !state.relics.includes(item.id));
    if (pool.length > 0) {
      const picked = shuffleWithSeed(pool, state.seed ^ (state.floor * 131));
      state.seed = picked.seed;
      state.pendingRelicChoices = picked.items.slice(0, 3).map((item) => item.id);
      state.phase = "relic-pick";
      return state;
    }
  }

  state.phase = "resolved";
  return state;
}

export function pickRelic(state: DungeonRunState, relicId: string): DungeonRunState {
  if (state.phase !== "relic-pick" || !state.pendingRelicChoices.includes(relicId)) return state;
  const next = structuredClone(state);
  applyRelicAcquire(next, relicId);
  const relic = RELIC_BY_ID.get(relicId);
  if (next.lastResult) next.lastResult.gainedRelicId = relicId;
  if (relic) {
    next.history = [`유물 획득 · ${relic.name}`, ...next.history].slice(0, 8);
  }
  next.pendingRelicChoices = [];
  next.phase = "resolved";
  return next;
}

export function nextFloor(state: DungeonRunState): DungeonRunState {
  if (state.phase !== "resolved") return state;
  const next = structuredClone(state);
  const currentEvent = getEvent(next.currentEventId);

  // If the player failed on the 12F boss but survived, let them clash with the boss again
  if (currentEvent.isBoss && next.lastResult && !next.lastResult.success) {
    next.phase = "encounter";
    next.roll = null;
    return next;
  }

  next.clearedFloors = Math.max(next.clearedFloors, next.floor);
  if (next.floor >= next.maxFloor) {
    next.phase = "victory";
    return next;
  }

  next.floor += 1;
  next.currentEventId = next.eventQueue[next.floor - 1] ?? next.eventQueue[next.eventQueue.length - 1];
  next.roll = null;
  next.phase = "encounter";

  // 되감기 스풀: 3개 층마다 리롤 +1 충전
  const hasSpool = ownedRelics(next).some((relic) => relic.effectType === "reroll_spool");
  if (hasSpool && (next.floor - 1) % 3 === 0) {
    next.rerolls += 1;
    next.history = [`되감기 스풀 작동 · 리롤 +1`, ...next.history].slice(0, 8);
  }

  return next;
}
