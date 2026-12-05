/** Endless data-driven D20 roguelike text dungeon engine (no reroll, max 1 boost per roll, multiple endings). */

import { clamp, shuffleWithSeed, stepSeed } from "@/lib/rng";
import rawEvents from "./data/events.json";
import rawRelics from "./data/relics.json";
import type {
  ChoiceOption,
  ClassDef,
  ClassId,
  DungeonEvent,
  DungeonRunState,
  EndingInfo,
  RelicDef,
  RollState,
  StatKey,
} from "./types";

export const BASE_BOOST = 3;
export const BOSS_INTERVAL = 12;

export const EVENTS: readonly DungeonEvent[] = rawEvents as DungeonEvent[];
export const RELICS: readonly RelicDef[] = rawRelics as RelicDef[];

const EVENT_BY_ID = new Map(EVENTS.map((item) => [item.id, item]));
const RELIC_BY_ID = new Map(RELICS.map((item) => [item.id, item]));

export const ALL_ENDINGS: readonly EndingInfo[] = (() => {
  const seen = new Set<string>();
  const list: EndingInfo[] = [];
  for (const ev of EVENTS) {
    for (const choice of ev.choices) {
      for (const outcome of [choice.onSuccess, choice.onFailure]) {
        if (outcome.ending && !seen.has(outcome.ending.id)) {
          seen.add(outcome.ending.id);
          list.push(outcome.ending);
        }
      }
    }
  }
  return list;
})();

export const CLASSES: readonly ClassDef[] = [
  {
    id: "WARRIOR",
    name: "전사",
    summary: "높은 HP와 STR 우세. 정면 돌파에 강합니다.",
    maxHp: 32,
    stats: { STR: 4, DEX: 1, INT: 0 },
    boosts: 3,
    gold: 20,
    startRelics: 0,
  },
  {
    id: "ROGUE",
    name: "도적",
    summary: "DEX 우세 + 보정 토큰 최다 보유.",
    maxHp: 26,
    stats: { STR: 1, DEX: 4, INT: 1 },
    boosts: 5,
    gold: 30,
    startRelics: 0,
  },
  {
    id: "MAGE",
    name: "마법사",
    summary: "INT 우세 + 시작 유물 1개 보유.",
    maxHp: 24,
    stats: { STR: 0, DEX: 1, INT: 4 },
    boosts: 3,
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

/** Gentle endless DC escalation after Floor 12 (+1 every 6 floors, capped at +4). */
export function getEffectiveDc(floor: number, choice: ChoiceOption): number {
  if (choice.stat === "NONE") return 0;
  const depthBonus = floor <= 12 ? 0 : Math.min(4, Math.floor((floor - 7) / 6));
  return choice.dc + depthBonus;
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
  boostUsed: boolean,
): RollState {
  const dc = getEffectiveDc(state.floor, choice);
  const mods = getCheckModifiers(state, choice.stat, dc);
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
  const success = isCrit ? true : isFumble ? false : total >= dc;

  return {
    choiceId: choice.id,
    stat: choice.stat,
    dc,
    rawDie,
    effectiveDie,
    statMod: mods.statMod,
    relicMod: mods.relicMod,
    boostApplied,
    boostUsed,
    total,
    isCrit,
    isFumble,
    success,
    floorApplied,
    fumbleGuarded,
  };
}

/** Exact success probability (0..100) across 1d20 given current stats, floor DC, and active relics. */
export function estimateSuccessChance(state: DungeonRunState, choice: ChoiceOption, withBoost = false): number {
  if (choice.stat === "NONE") return 100;
  const boost = withBoost ? getBoostPower(state) : 0;
  let wins = 0;
  for (let face = 1; face <= 20; face += 1) {
    if (evaluateDie(state, choice, face, boost, withBoost).success) wins += 1;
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
  } else if (relic.effectType === "boost_spool") {
    state.boosts += relic.value ?? 2;
  }
}

function drawNextEvent(floor: number, recentEventIds: string[], seed: number) {
  const bosses = EVENTS.filter((ev) => ev.isBoss);
  if (floor > 0 && floor % BOSS_INTERVAL === 0 && bosses.length > 0) {
    const rolled = stepSeed(seed);
    const boss = bosses[Math.floor(rolled.value * bosses.length)];
    return { eventId: boss.id, seed: rolled.seed };
  }

  const eligible = EVENTS.filter((ev) => !ev.isBoss && (ev.minFloor ?? 1) <= floor);
  const recentSet = new Set(recentEventIds.slice(0, 6));
  let pool = eligible.filter((ev) => !recentSet.has(ev.id));
  if (pool.length === 0) {
    const lastId = recentEventIds[0];
    pool = eligible.filter((ev) => ev.id !== lastId);
  }
  if (pool.length === 0) pool = eligible;

  const rolled = stepSeed(seed);
  const picked = pool[Math.floor(rolled.value * pool.length)] ?? EVENTS[0];
  return { eventId: picked.id, seed: rolled.seed };
}

export function createRun(classId: ClassId, seed: number): DungeonRunState {
  const cls = getClassDef(classId);
  const first = drawNextEvent(1, [], seed >>> 0);
  let cursor = first.seed;

  const state: DungeonRunState = {
    v: 2,
    seed: cursor,
    classId: cls.id,
    floor: 1,
    hp: cls.maxHp,
    maxHp: cls.maxHp,
    gold: cls.gold,
    stats: { ...cls.stats },
    boosts: cls.boosts,
    relics: [],
    recentEventIds: [first.eventId],
    currentEventId: first.eventId,
    phase: "encounter",
    roll: null,
    pendingRelicChoices: [],
    lastResult: null,
    ending: null,
    history: [`${cls.name}(으)로 끝없는 던전에 입장했습니다.`],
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
  let boostUsed = false;
  if (preBoost && next.boosts > 0) {
    next.boosts -= 1;
    boostApplied = getBoostPower(next);
    boostUsed = true;
  }

  const rolled = rollD20(next.seed);
  next.seed = rolled.seed;
  next.roll = evaluateDie(next, choice, rolled.die, boostApplied, boostUsed);
  next.phase = "rolled";
  return next;
}

/** Apply boost at most ONCE per dice roll. */
export function applyBoost(state: DungeonRunState): DungeonRunState {
  if (state.phase !== "rolled" || !state.roll || state.boosts <= 0) return state;
  if (state.roll.boostUsed || state.roll.isFumble) return state;
  const event = getEvent(state.currentEventId);
  const choice = event.choices.find((item) => item.id === state.roll?.choiceId);
  if (!choice) return state;

  const next = structuredClone(state);
  next.boosts -= 1;
  const power = getBoostPower(next);
  const prev = next.roll!;
  next.roll = evaluateDie(next, choice, prev.rawDie, prev.boostApplied + power, true);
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
  let boostDelta = outcome.boostDelta ?? 0;
  const notes: string[] = [];

  if (success && choice.stat !== "NONE") {
    state.successes += 1;
    if (isCrit) {
      state.crits += 1;
      hpDelta += 2;
      goldDelta += 10;
      boostDelta += 1;
      notes.push("대성공 보너스 HP +2 · +10G · 보정 +1");
    }
    for (const relic of ownedRelics(state)) {
      if (relic.effectType === "heal_on_success") {
        hpDelta += relic.value ?? 2;
      } else if (relic.effectType === "gold_on_success") {
        goldDelta += relic.value ?? 12;
      }
    }
  } else if (!success && choice.stat !== "NONE") {
    if (isFumble && !outcome.ending) {
      hpDelta -= 1;
      notes.push("대실패 추가 피해 HP -1");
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

  const prevBoosts = state.boosts;
  state.boosts = Math.max(0, state.boosts + boostDelta);
  const actualBoostDelta = state.boosts - prevBoosts;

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
    boostDelta: actualBoostDelta,
    ending: outcome.ending,
    log: fullLog,
  };
  state.history = [`${state.floor}F ${event.title}: ${fullLog}`, ...state.history].slice(0, 8);

  if (state.hp <= 0) {
    state.phase = "gameover";
    return state;
  }

  if (outcome.ending) {
    state.ending = outcome.ending;
    state.phase = "ending";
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

  next.floor += 1;
  const drawn = drawNextEvent(next.floor, next.recentEventIds, next.seed);
  next.seed = drawn.seed;
  next.currentEventId = drawn.eventId;
  next.recentEventIds = [drawn.eventId, ...next.recentEventIds].slice(0, 8);
  next.roll = null;
  next.phase = "encounter";

  // 4개 층마다 기본 집중 회복: 보정 +1
  if ((next.floor - 1) % 4 === 0) {
    next.boosts += 1;
    next.history = [`${next.floor}F 진입 · 집중 회복 (보정 +1)`, ...next.history].slice(0, 8);
  }

  // 충전 스풀 유물: 3개 층마다 추가 보정 +1
  const hasSpool = ownedRelics(next).some((relic) => relic.effectType === "boost_spool");
  if (hasSpool && (next.floor - 1) % 3 === 0) {
    next.boosts += 1;
    next.history = [`충전 스풀 작동 · 보정 +1`, ...next.history].slice(0, 8);
  }

  return next;
}
