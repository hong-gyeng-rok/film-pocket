/** D&D 5e-faithful endless data-driven D20 roguelike text dungeon engine. */

import { clamp, shuffleWithSeed, stepSeed } from "@/lib/rng";
import rawEvents from "./data/events.json";
import rawRelics from "./data/relics.json";
import type {
  AbilityKey,
  CheckKind,
  ChoiceOption,
  ClassDef,
  ClassId,
  ConditionId,
  DungeonEvent,
  DungeonRunState,
  EndingInfo,
  RelicDef,
  RollMode,
  RollState,
  StatKey,
} from "./types";

export const BASE_BOOST = 3;
export const BOSS_INTERVAL = 12;

export const ABILITIES: readonly AbilityKey[] = ["STR", "DEX", "CON", "INT", "WIS", "CHA"];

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

/** Official D&D 5e ability modifier formula: floor((score - 10) / 2). */
export function abilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

/** Official D&D 5e proficiency bonus progression (+2 at Lv1-4, +3 at Lv5-8, ...). */
export function proficiencyBonus(level: number): number {
  return 2 + Math.floor((Math.max(1, level) - 1) / 4);
}

export function xpForNextLevel(level: number): number {
  return 80 + Math.max(0, level - 1) * 35;
}

export const CLASSES: readonly ClassDef[] = [
  {
    id: "WARRIOR",
    name: "파이터",
    english: "FIGHTER",
    summary: "높은 HP·근력/건강 숙련. 정면 돌파와 휴식 회복에 강합니다.",
    featureName: "재기 (Second Wind)",
    featureText: "전투 판정 +1 · 짧은 휴식 시 추가 HP +3",
    maxHp: 34,
    hitDie: 10,
    startHitDice: 3,
    maxSlots: 2,
    slotLabel: "기교",
    canCastHeal: false,
    scores: { STR: 16, DEX: 12, CON: 14, INT: 8, WIS: 10, CHA: 10 },
    proficiencies: ["STR", "CON"],
    advantageTags: [],
    boosts: 3,
    gold: 25,
    startRelics: 0,
  },
  {
    id: "ROGUE",
    name: "로그",
    english: "ROGUE",
    summary: "민첩/매력 숙련 · 전문성(Expertise)과 영감 토큰 최다 보유.",
    featureName: "전문성 (Expertise)",
    featureText: "DEX 판정 추가 숙련 · 함정(trap) 조우 자동 유리",
    maxHp: 28,
    hitDie: 8,
    startHitDice: 2,
    maxSlots: 2,
    slotLabel: "기교",
    canCastHeal: false,
    scores: { STR: 10, DEX: 16, CON: 12, INT: 12, WIS: 10, CHA: 14 },
    proficiencies: ["DEX", "CHA"],
    expertise: "DEX",
    advantageTags: ["trap"],
    boosts: 5,
    gold: 35,
    startRelics: 0,
  },
  {
    id: "MAGE",
    name: "위저드",
    english: "WIZARD",
    summary: "지능/지혜 숙련 · 주문 슬롯 3칸 + 시작 마법 유물 1개.",
    featureName: "비전 학파 (Arcane)",
    featureText: "비전(arcane) 조우 자동 유리 · 주문 슬롯으로 판정 유리",
    maxHp: 24,
    hitDie: 6,
    startHitDice: 2,
    maxSlots: 3,
    slotLabel: "주문",
    canCastHeal: false,
    scores: { STR: 8, DEX: 12, CON: 10, INT: 16, WIS: 14, CHA: 10 },
    proficiencies: ["INT", "WIS"],
    advantageTags: ["arcane"],
    boosts: 3,
    gold: 25,
    startRelics: 1,
  },
  {
    id: "CLERIC",
    name: "클레릭",
    english: "CLERIC",
    summary: "지혜/매력 숙련 · 신성 치유 주문 + 축복으로 자동 보정 강화.",
    featureName: "신성 축복 (Bless)",
    featureText: "언데드 조우 유리 · 영감 위력 +1 · 상처 치유 시전 가능",
    maxHp: 30,
    hitDie: 8,
    startHitDice: 2,
    maxSlots: 3,
    slotLabel: "신력",
    canCastHeal: true,
    scores: { STR: 12, DEX: 10, CON: 14, INT: 10, WIS: 16, CHA: 14 },
    proficiencies: ["WIS", "CHA"],
    advantageTags: ["undead"],
    boosts: 4,
    gold: 25,
    startRelics: 0,
  },
  {
    id: "PALADIN",
    name: "팔라딘",
    english: "PALADIN",
    summary: "근력/매력 숙련 · 보호의 오라로 모든 내성 굴림을 수호.",
    featureName: "보호의 오라 (Aura)",
    featureText: "모든 내성(Save) +2 · 실패 피해 -1 · 신성 치유 가능",
    maxHp: 34,
    hitDie: 10,
    startHitDice: 3,
    maxSlots: 2,
    slotLabel: "신력",
    canCastHeal: true,
    scores: { STR: 16, DEX: 8, CON: 14, INT: 10, WIS: 12, CHA: 14 },
    proficiencies: ["STR", "CHA"],
    saveAura: 2,
    advantageTags: ["undead"],
    boosts: 3,
    gold: 25,
    startRelics: 0,
  },
  {
    id: "RANGER",
    name: "레인저",
    english: "RANGER",
    summary: "민첩/지혜 숙련 · 야생·함정 탐색과 보급에 특화된 순찰자.",
    featureName: "자연 탐색가 (Explorer)",
    featureText: "야생·함정 조우 자동 유리 · 판정 성공 시 +5G",
    maxHp: 30,
    hitDie: 10,
    startHitDice: 3,
    maxSlots: 2,
    slotLabel: "주문",
    canCastHeal: false,
    scores: { STR: 12, DEX: 16, CON: 12, INT: 10, WIS: 14, CHA: 8 },
    proficiencies: ["DEX", "WIS"],
    advantageTags: ["wild", "trap"],
    boosts: 4,
    gold: 30,
    startRelics: 0,
  },
  {
    id: "BARD",
    name: "바드",
    english: "BARD",
    summary: "매력/민첩 숙련 · 팔방미인으로 모든 판정에 안정적인 보정.",
    featureName: "팔방미인 (Jack of All Trades)",
    featureText: "비숙련 판정에도 숙련 절반 적용 · 교섭 유리 · 치유 시전",
    maxHp: 26,
    hitDie: 8,
    startHitDice: 2,
    maxSlots: 3,
    slotLabel: "주문",
    canCastHeal: true,
    scores: { STR: 8, DEX: 14, CON: 10, INT: 12, WIS: 12, CHA: 16 },
    proficiencies: ["CHA", "DEX"],
    jackOfAllTrades: true,
    advantageTags: ["social"],
    boosts: 5,
    gold: 30,
    startRelics: 0,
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

export function getAvailableChoices(state: DungeonRunState, event: DungeonEvent): ChoiceOption[] {
  return event.choices.filter(
    (choice) => !choice.requiredClasses || choice.requiredClasses.includes(state.classId),
  );
}

export function getBoostPower(state: DungeonRunState): number {
  let bonus = state.classId === "CLERIC" ? 1 : 0;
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

export function resolveCheckKind(choice: ChoiceOption): CheckKind {
  if (choice.stat === "NONE") return "none";
  return choice.checkKind ?? "check";
}

export function getRollMode(state: DungeonRunState, event: DungeonEvent, choice: ChoiceOption): RollMode {
  if (choice.stat === "NONE") return "normal";
  const cls = getClassDef(state.classId);
  const kind = resolveCheckKind(choice);

  let hasAdv = false;
  let hasDis = false;

  if (state.focusArmed && state.slots > 0) hasAdv = true;
  if (state.conditions.includes("blessed")) hasAdv = true;

  const eventTags = event.tags ?? [];
  if (
    cls.advantageTags.some((tag) => eventTags.includes(tag) || choice.advantageTag === tag)
  ) {
    hasAdv = true;
  }

  for (const relic of ownedRelics(state)) {
    if (relic.effectType === "adv_save" && kind === "save") hasAdv = true;
    if (relic.effectType === "adv_combat" && kind === "combat") hasAdv = true;
  }

  if (state.conditions.includes("poisoned")) hasDis = true;

  // D&D 5e rule: advantage and disadvantage cancel each other out
  if (hasAdv && hasDis) return "normal";
  if (hasAdv) return "advantage";
  if (hasDis) return "disadvantage";
  return "normal";
}

export function getCheckModifiers(
  state: DungeonRunState,
  stat: StatKey,
  dc: number,
  checkKind: CheckKind = "check",
) {
  if (stat === "NONE") {
    return {
      abilityMod: 0,
      proficiencyBonus: 0,
      relicMod: 0,
      classMod: 0,
      conditionMod: 0,
      totalMod: 0,
      critMin: 20,
      rollFloor: 1,
      hasFumbleGuard: false,
      isProficient: false,
    };
  }

  const cls = getClassDef(state.classId);
  const abMod = abilityMod(state.scores[stat]);
  const prof = proficiencyBonus(state.level);
  const isProficient = cls.proficiencies.includes(stat);

  let appliedProf = 0;
  if (isProficient) {
    appliedProf = prof;
    if (cls.expertise === stat) {
      appliedProf += Math.ceil(prof / 2);
    }
  } else if (cls.jackOfAllTrades) {
    appliedProf = Math.floor(prof / 2);
  }

  let classMod = 0;
  if (cls.id === "WARRIOR" && checkKind === "combat") classMod += 1;
  if (cls.saveAura && checkKind === "save") classMod += cls.saveAura;

  let relicMod = 0;
  let critMin = 20;
  let rollFloor = 1;
  let hasFumbleGuard = false;

  for (const relic of ownedRelics(state)) {
    const val = relic.value ?? 0;
    if (relic.effectType === "stat_bonus_str" && stat === "STR") relicMod += val;
    else if (relic.effectType === "stat_bonus_dex" && stat === "DEX") relicMod += val;
    else if (relic.effectType === "stat_bonus_con" && stat === "CON") relicMod += val;
    else if (relic.effectType === "stat_bonus_int" && stat === "INT") relicMod += val;
    else if (relic.effectType === "stat_bonus_wis" && stat === "WIS") relicMod += val;
    else if (relic.effectType === "stat_bonus_cha" && stat === "CHA") relicMod += val;
    else if (relic.effectType === "save_bonus" && checkKind === "save") relicMod += val;
    else if (relic.effectType === "check_bonus" && checkKind === "check") relicMod += val;
    else if (relic.effectType === "high_dc_bonus" && dc >= 15) relicMod += val;
    else if (relic.effectType === "gold_mod" && val > 0) relicMod += Math.min(3, Math.floor(state.gold / val));
    else if (relic.effectType === "crit_range" && val > 0) critMin = Math.min(critMin, val);
    else if (relic.effectType === "roll_floor" && val > 1) rollFloor = Math.max(rollFloor, val);
    else if (relic.effectType === "fumble_guard") hasFumbleGuard = true;
  }

  const conditionMod = state.conditions.includes("exhausted") ? -1 : 0;

  return {
    abilityMod: abMod,
    proficiencyBonus: appliedProf,
    relicMod,
    classMod,
    conditionMod,
    totalMod: abMod + appliedProf + relicMod + classMod + conditionMod,
    critMin,
    rollFloor,
    hasFumbleGuard,
    isProficient,
  };
}

function evaluateDie(
  state: DungeonRunState,
  choice: ChoiceOption,
  mode: RollMode,
  dice: number[],
  rawDie: number,
  boostApplied: number,
  boostUsed: boolean,
  focusUsed: boolean,
): RollState {
  const dc = getEffectiveDc(state.floor, choice);
  const checkKind = resolveCheckKind(choice);
  const mods = getCheckModifiers(state, choice.stat, dc, checkKind);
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
  const total = effectiveDie + mods.totalMod + boostApplied;
  const success = isCrit ? true : isFumble ? false : total >= dc;

  return {
    choiceId: choice.id,
    stat: choice.stat,
    checkKind,
    dc,
    mode,
    dice,
    rawDie,
    effectiveDie,
    abilityMod: mods.abilityMod,
    proficiencyBonus: mods.proficiencyBonus,
    relicMod: mods.relicMod,
    classMod: mods.classMod,
    conditionMod: mods.conditionMod,
    boostApplied,
    boostUsed,
    focusUsed,
    total,
    isCrit,
    isFumble,
    success,
    floorApplied,
    fumbleGuarded,
  };
}

/** Exact success probability (0..100) including Advantage (400 pairs) or Disadvantage (400 pairs). */
export function estimateSuccessChance(
  state: DungeonRunState,
  event: DungeonEvent,
  choice: ChoiceOption,
  withBoost = false,
): number {
  if (choice.stat === "NONE") return 100;
  const mode = getRollMode(state, event, choice);
  const boost = withBoost ? getBoostPower(state) : 0;

  if (mode === "normal") {
    let wins = 0;
    for (let face = 1; face <= 20; face += 1) {
      if (evaluateDie(state, choice, mode, [face], face, boost, withBoost, false).success) wins += 1;
    }
    return Math.round((wins / 20) * 100);
  }

  let wins = 0;
  for (let d1 = 1; d1 <= 20; d1 += 1) {
    for (let d2 = 1; d2 <= 20; d2 += 1) {
      const chosen = mode === "advantage" ? Math.max(d1, d2) : Math.min(d1, d2);
      if (evaluateDie(state, choice, mode, [d1, d2], chosen, boost, withBoost, false).success) wins += 1;
    }
  }
  return Math.round((wins / 400) * 100);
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
    const gain = relic.value ?? 8;
    state.maxHp += gain;
    state.hp = Math.min(state.maxHp, state.hp + gain);
  } else if (relic.effectType === "stat_bonus_con") {
    state.maxHp += 4;
    state.hp = Math.min(state.maxHp, state.hp + 4);
  } else if (relic.effectType === "boost_spool") {
    state.boosts += relic.value ?? 2;
  } else if (relic.effectType === "check_bonus") {
    state.boosts += 1;
  } else if (relic.effectType === "slot_bonus") {
    const gain = relic.value ?? 1;
    state.maxSlots += gain;
    state.slots = Math.min(state.maxSlots, state.slots + gain);
  } else if (relic.effectType === "rest_bonus") {
    state.maxHitDice += 1;
    state.hitDice = Math.min(state.maxHitDice, state.hitDice + 1);
  } else if (relic.effectType === "death_save_bonus") {
    state.deathSavesLeft += relic.value ?? 1;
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
    v: 3,
    seed: cursor,
    classId: cls.id,
    level: 1,
    xp: 0,
    nextLevelXp: xpForNextLevel(1),
    floor: 1,
    hp: cls.maxHp,
    maxHp: cls.maxHp,
    gold: cls.gold,
    scores: { ...cls.scores },
    hitDice: cls.startHitDice,
    maxHitDice: cls.startHitDice,
    slots: cls.maxSlots,
    maxSlots: cls.maxSlots,
    focusArmed: false,
    boosts: cls.boosts,
    deathSavesLeft: 1,
    conditions: [],
    relics: [],
    recentEventIds: [first.eventId],
    currentEventId: first.eventId,
    phase: "encounter",
    roll: null,
    pendingRelicChoices: [],
    pendingLevelUp: false,
    lastResult: null,
    ending: null,
    history: [`${cls.name}(${cls.english}) Lv.1로 끝없는 던전에 입장했습니다.`],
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

export function toggleFocusAdvantage(state: DungeonRunState): DungeonRunState {
  if (state.phase !== "encounter" || state.slots <= 0) return state;
  return { ...state, focusArmed: !state.focusArmed };
}

export function shortRestHealAmount(state: DungeonRunState): number {
  const cls = getClassDef(state.classId);
  const base = Math.floor(cls.hitDie / 2) + 1 + Math.max(0, abilityMod(state.scores.CON));
  const fighterBonus = cls.id === "WARRIOR" ? 3 : cls.id === "RANGER" ? 2 : 0;
  let relicBonus = 0;
  for (const relic of ownedRelics(state)) {
    if (relic.effectType === "rest_bonus") relicBonus += relic.value ?? 4;
  }
  return base + fighterBonus + relicBonus;
}

export function takeShortRest(state: DungeonRunState): DungeonRunState {
  if ((state.phase !== "encounter" && state.phase !== "resolved") || state.hitDice <= 0) return state;
  const next = structuredClone(state);
  next.hitDice -= 1;
  const heal = shortRestHealAmount(next);
  const prevHp = next.hp;
  next.hp = clamp(next.hp + heal, 0, next.maxHp);
  const actual = next.hp - prevHp;
  const recoveredSlot = next.slots < next.maxSlots ? 1 : 0;
  next.slots = Math.min(next.maxSlots, next.slots + recoveredSlot);
  const clearedExhaust = next.conditions.includes("exhausted");
  next.conditions = next.conditions.filter((c) => c !== "exhausted");
  const cls = getClassDef(next.classId);
  const parts = [`HP +${actual}`];
  if (recoveredSlot > 0) parts.push(`${cls.slotLabel} +1`);
  if (clearedExhaust) parts.push("탈진 해제");
  next.history = [`짧은 휴식 (히트 다이스 1 소모): ${parts.join(" · ")}`, ...next.history].slice(0, 8);
  return next;
}

export function castCureWounds(state: DungeonRunState): DungeonRunState {
  const cls = getClassDef(state.classId);
  if (!cls.canCastHeal || state.slots <= 0) return state;
  if (state.phase !== "encounter" && state.phase !== "resolved") return state;
  if (state.hp >= state.maxHp && !state.conditions.includes("poisoned")) return state;

  const next = structuredClone(state);
  next.slots -= 1;
  const castMod = Math.max(1, abilityMod(next.scores.WIS), abilityMod(next.scores.CHA));
  const heal = 7 + castMod;
  const prevHp = next.hp;
  next.hp = clamp(next.hp + heal, 0, next.maxHp);
  const actual = next.hp - prevHp;
  const curedPoison = next.conditions.includes("poisoned");
  next.conditions = next.conditions.filter((c) => c !== "poisoned");
  next.history = [
    `상처 치유 시전: HP +${actual}${curedPoison ? " · 중독 해독" : ""}`,
    ...next.history,
  ].slice(0, 8);
  return next;
}

export function chooseOption(
  state: DungeonRunState,
  choiceId: string,
  forcedDice?: number | [number, number],
  forcedDeathDie?: number,
): DungeonRunState {
  if (state.phase !== "encounter") return state;
  const event = getEvent(state.currentEventId);
  const choice = getAvailableChoices(state, event).find((item) => item.id === choiceId);
  if (!choice || !canAffordChoice(state, choice)) return state;

  const next = structuredClone(state);

  if (choice.stat === "NONE") {
    next.focusArmed = false;
    return finalizeOutcome(next, event, choice, true, false, false, null, forcedDeathDie);
  }

  const mode = getRollMode(next, event, choice);
  const focusUsed = next.focusArmed && next.slots > 0;
  if (focusUsed) {
    next.slots -= 1;
  }
  next.focusArmed = false;

  // Consume one-shot conditions that affected this roll
  if (next.conditions.includes("blessed")) {
    next.conditions = next.conditions.filter((c) => c !== "blessed");
  }
  if (next.conditions.includes("poisoned")) {
    next.conditions = next.conditions.filter((c) => c !== "poisoned");
  }

  let dice: number[];
  if (Array.isArray(forcedDice)) {
    const d1 = clamp(Math.floor(forcedDice[0]), 1, 20);
    const d2 = clamp(Math.floor(forcedDice[1]), 1, 20);
    dice = mode === "normal" ? [d1] : [d1, d2];
  } else if (forcedDice != null) {
    const d1 = clamp(Math.floor(forcedDice), 1, 20);
    dice = mode === "normal" ? [d1] : [d1, d1];
  } else if (mode === "normal") {
    const r1 = rollD20(next.seed);
    next.seed = r1.seed;
    dice = [r1.die];
  } else {
    const r1 = rollD20(next.seed);
    const r2 = rollD20(r1.seed);
    next.seed = r2.seed;
    dice = [r1.die, r2.die];
  }

  const rawDie =
    mode === "advantage"
      ? Math.max(...dice)
      : mode === "disadvantage"
        ? Math.min(...dice)
        : dice[0];

  let roll = evaluateDie(next, choice, mode, dice, rawDie, 0, false, focusUsed);

  // Automatic single boost (Inspiration) per roll: spend 1 token only when it flips a non-fumble miss
  if (!roll.success && !roll.isFumble && next.boosts > 0) {
    const power = getBoostPower(next);
    if (roll.total + power >= roll.dc) {
      next.boosts -= 1;
      roll = evaluateDie(next, choice, mode, dice, rawDie, power, true, focusUsed);
    }
  }

  next.roll = null;
  return finalizeOutcome(next, event, choice, roll.success, roll.isCrit, roll.isFumble, roll, forcedDeathDie);
}

function addConditionUnique(list: ConditionId[], cond: ConditionId): ConditionId[] {
  return list.includes(cond) ? list : [...list, cond];
}

function finalizeOutcome(
  state: DungeonRunState,
  event: DungeonEvent,
  choice: ChoiceOption,
  success: boolean,
  isCrit: boolean,
  isFumble: boolean,
  roll: RollState | null,
  forcedDeathDie?: number,
): DungeonRunState {
  const outcome = success ? choice.onSuccess : choice.onFailure;
  const cls = getClassDef(state.classId);
  let hpDelta = outcome.hpDelta ?? 0;
  let goldDelta = outcome.goldDelta ?? 0;
  let boostDelta = outcome.boostDelta ?? 0;
  let xpDelta = outcome.xpDelta ?? (choice.stat === "NONE" ? 15 : success ? 35 : 15);
  const hitDiceDelta = outcome.hitDiceDelta ?? 0;
  const spellSlotDelta = outcome.spellSlotDelta ?? 0;
  const notes: string[] = [];

  if (roll?.focusUsed) {
    notes.push(`${cls.slotLabel} 집중으로 유리 적용`);
  }
  if (roll?.boostUsed) {
    notes.push(`영감 자동보정 +${roll.boostApplied} 발동`);
  }

  if (success && choice.stat !== "NONE") {
    state.successes += 1;
    if (cls.id === "RANGER") {
      goldDelta += 5;
    }
    if (isCrit) {
      state.crits += 1;
      hpDelta += 2;
      goldDelta += 10;
      boostDelta += 1;
      xpDelta += 15;
      notes.push("대성공 보너스 HP +2 · +10G · 영감 +1");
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
      let reduce = cls.id === "PALADIN" ? 1 : 0;
      for (const relic of ownedRelics(state)) {
        if (relic.effectType === "damage_reduce") reduce += relic.value ?? 2;
        if (relic.effectType === "save_bonus") reduce += 1;
      }
      if (reduce > 0) {
        hpDelta = Math.min(-1, hpDelta + reduce);
      }
    }
  }

  if (outcome.addCondition) {
    state.conditions = addConditionUnique(state.conditions, outcome.addCondition);
  }
  if (outcome.clearCondition) {
    state.conditions = state.conditions.filter((c) => c !== outcome.clearCondition);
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

  if (hitDiceDelta !== 0) {
    state.hitDice = clamp(state.hitDice + hitDiceDelta, 0, state.maxHitDice);
  }
  if (spellSlotDelta !== 0) {
    state.slots = clamp(state.slots + spellSlotDelta, 0, state.maxSlots);
  }

  state.xp += xpDelta;
  const canLevelUp = state.xp >= state.nextLevelXp && state.level < 20;

  // D&D 5e Death Saving Throw when HP drops to 0!
  let deathSaveResult: { die: number; saved: boolean; crit: boolean; healedTo: number } | undefined;
  if (state.hp <= 0 && !outcome.ending && state.deathSavesLeft > 0) {
    state.deathSavesLeft -= 1;
    let deathDie: number;
    if (forcedDeathDie != null) {
      deathDie = clamp(Math.floor(forcedDeathDie), 1, 20);
    } else {
      const rolled = rollD20(state.seed);
      state.seed = rolled.seed;
      deathDie = rolled.die;
    }
    if (deathDie >= 10) {
      const critSave = deathDie === 20;
      const healedTo = critSave ? Math.min(state.maxHp, 5) : 1;
      state.hp = healedTo;
      if (critSave) state.conditions = addConditionUnique(state.conditions, "blessed");
      deathSaveResult = { die: deathDie, saved: true, crit: critSave, healedTo };
      notes.push(
        critSave
          ? `죽음 내성 NAT 20! 기적 생환(HP ${healedTo} + 축복)`
          : `죽음 내성 ${deathDie} 성공! HP 1로 생환`,
      );
    } else {
      deathSaveResult = { die: deathDie, saved: false, crit: false, healedTo: 0 };
      notes.push(`죽음 내성 ${deathDie} 실패 (DC 10)`);
    }
  }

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
    xpDelta,
    deathSave: deathSaveResult,
    ending: outcome.ending,
    roll,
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

  state.pendingLevelUp = canLevelUp;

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

  if (state.pendingLevelUp) {
    state.phase = "level-up";
    return state;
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
  next.phase = next.pendingLevelUp ? "level-up" : "resolved";
  return next;
}

export function applyLevelUp(state: DungeonRunState, choice: AbilityKey | "TOUGH"): DungeonRunState {
  if (state.phase !== "level-up") return state;
  const next = structuredClone(state);
  const cls = getClassDef(next.classId);

  next.xp = Math.max(0, next.xp - next.nextLevelXp);
  next.level += 1;
  next.nextLevelXp = xpForNextLevel(next.level);
  next.pendingLevelUp = false;

  const prevConMod = abilityMod(next.scores.CON);
  const hpGain = Math.max(3, Math.floor(cls.hitDie / 2) + 1 + Math.max(0, prevConMod));
  next.maxHp += hpGain;
  next.hp = Math.min(next.maxHp, next.hp + hpGain);
  next.hitDice = Math.min(next.maxHitDice, next.hitDice + 1);
  next.slots = Math.min(next.maxSlots, next.slots + 1);

  let label = "";
  if (choice === "TOUGH") {
    next.maxHp += 6;
    next.hp = Math.min(next.maxHp, next.hp + 6);
    next.maxHitDice += 1;
    next.hitDice = Math.min(next.maxHitDice, next.hitDice + 1);
    label = "강인함 재주 (최대 HP +6 · 히트 다이스 +1)";
  } else {
    next.scores[choice] = Math.min(20, next.scores[choice] + 2);
    const newConMod = abilityMod(next.scores.CON);
    if (choice === "CON" && newConMod > prevConMod) {
      const retro = (newConMod - prevConMod) * next.level;
      next.maxHp += retro;
      next.hp = Math.min(next.maxHp, next.hp + retro);
    }
    label = `${choice} +2 (현재 ${next.scores[choice]}, 보정 ${abilityMod(next.scores[choice]) >= 0 ? "+" : ""}${abilityMod(next.scores[choice])})`;
  }

  if (next.lastResult) next.lastResult.leveledUpTo = next.level;
  next.history = [`Lv.${next.level} 달성! HP +${hpGain} · ${label}`, ...next.history].slice(0, 8);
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
  next.focusArmed = false;
  next.phase = "encounter";

  // Every 4 floors: inspiration +1, hit die +1, spell slot +1
  if ((next.floor - 1) % 4 === 0) {
    next.boosts += 1;
    next.hitDice = Math.min(next.maxHitDice, next.hitDice + 1);
    next.slots = Math.min(next.maxSlots, next.slots + 1);
    next.history = [`${next.floor}F 진입 · 야영 정비 (영감·다이스·슬롯 +1)`, ...next.history].slice(0, 8);
  }

  // Inspiration pearl relic: +1 boost every 3 floors
  const hasSpool = ownedRelics(next).some((relic) => relic.effectType === "boost_spool");
  if (hasSpool && (next.floor - 1) % 3 === 0) {
    next.boosts += 1;
    next.history = [`영감의 진주 작동 · 영감 +1`, ...next.history].slice(0, 8);
  }

  return next;
}
