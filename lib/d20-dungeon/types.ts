export type AbilityKey = "STR" | "DEX" | "CON" | "INT" | "WIS" | "CHA";
export type StatKey = AbilityKey | "NONE";

export type CheckKind = "check" | "save" | "combat" | "none";

export type EncounterTag = "combat" | "trap" | "arcane" | "undead" | "social" | "wild" | "merchant" | "rest";

export type ConditionId = "blessed" | "poisoned" | "exhausted";

export type RollMode = "advantage" | "normal" | "disadvantage";

export type EndingTone = "HAPPY" | "BAD";

export interface EndingInfo {
  id: string;
  title: string;
  tone: EndingTone;
  epilogue: string;
}

export interface ChoiceOutcome {
  hpDelta?: number;
  goldDelta?: number;
  boostDelta?: number;
  xpDelta?: number;
  hitDiceDelta?: number;
  spellSlotDelta?: number;
  relicDrop?: boolean;
  addCondition?: ConditionId;
  clearCondition?: ConditionId;
  ending?: EndingInfo;
  log: string;
}

export type ClassId =
  | "WARRIOR"
  | "ROGUE"
  | "MAGE"
  | "CLERIC"
  | "PALADIN"
  | "RANGER"
  | "BARD";

export interface ChoiceOption {
  id: string;
  label: string;
  stat: StatKey;
  checkKind?: CheckKind;
  dc: number;
  advantageTag?: EncounterTag;
  requiredClasses?: ClassId[];
  onSuccess: ChoiceOutcome;
  onFailure: ChoiceOutcome;
}

export interface DungeonEvent {
  id: string;
  title: string;
  description: string;
  tags?: EncounterTag[];
  isBoss?: boolean;
  minFloor?: number;
  choices: ChoiceOption[];
}

export interface RelicDef {
  id: string;
  name: string;
  description: string;
  effectType: string;
  value?: number;
}

export interface ClassDef {
  id: ClassId;
  name: string;
  english: string;
  summary: string;
  featureName: string;
  featureText: string;
  maxHp: number;
  hitDie: 6 | 8 | 10;
  startHitDice: number;
  maxSlots: number;
  slotLabel: string;
  canCastHeal: boolean;
  scores: Record<AbilityKey, number>;
  proficiencies: AbilityKey[];
  expertise?: AbilityKey;
  jackOfAllTrades?: boolean;
  saveAura?: number;
  advantageTags: EncounterTag[];
  boosts: number;
  gold: number;
  startRelics: number;
}

export interface RollState {
  choiceId: string;
  stat: StatKey;
  checkKind: CheckKind;
  dc: number;
  mode: RollMode;
  dice: number[];
  rawDie: number;
  effectiveDie: number;
  abilityMod: number;
  proficiencyBonus: number;
  relicMod: number;
  classMod: number;
  conditionMod: number;
  boostApplied: number;
  boostUsed: boolean;
  focusUsed: boolean;
  total: number;
  isCrit: boolean;
  isFumble: boolean;
  success: boolean;
  floorApplied: boolean;
  fumbleGuarded: boolean;
}

export interface DeathSaveResult {
  die: number;
  saved: boolean;
  crit: boolean;
  healedTo: number;
}

export interface ResolutionRecord {
  floor: number;
  eventTitle: string;
  choiceLabel: string;
  success: boolean;
  isCrit: boolean;
  isFumble: boolean;
  hpDelta: number;
  goldDelta: number;
  boostDelta: number;
  xpDelta: number;
  gainedRelicId?: string;
  leveledUpTo?: number;
  deathSave?: DeathSaveResult;
  ending?: EndingInfo;
  roll?: RollState | null;
  log: string;
}

export type DungeonPhase =
  | "encounter"
  | "relic-pick"
  | "level-up"
  | "resolved"
  | "ending"
  | "gameover";

export interface DungeonRunState {
  v: 3;
  seed: number;
  classId: ClassId;
  level: number;
  xp: number;
  nextLevelXp: number;
  floor: number;
  hp: number;
  maxHp: number;
  gold: number;
  scores: Record<AbilityKey, number>;
  hitDice: number;
  maxHitDice: number;
  slots: number;
  maxSlots: number;
  focusArmed: boolean;
  boosts: number;
  deathSavesLeft: number;
  conditions: ConditionId[];
  relics: string[];
  recentEventIds: string[];
  currentEventId: string;
  phase: DungeonPhase;
  roll: RollState | null;
  pendingRelicChoices: string[];
  pendingLevelUp: boolean;
  lastResult: ResolutionRecord | null;
  ending: EndingInfo | null;
  history: string[];
  successes: number;
  crits: number;
}

export interface DungeonBlob {
  v: 3;
  run: DungeonRunState | null;
  endings: string[];
}
