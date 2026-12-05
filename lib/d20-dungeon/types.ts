export type StatKey = "STR" | "DEX" | "INT" | "NONE";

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
  relicDrop?: boolean;
  ending?: EndingInfo;
  log: string;
}

export interface ChoiceOption {
  id: string;
  label: string;
  stat: StatKey;
  dc: number;
  onSuccess: ChoiceOutcome;
  onFailure: ChoiceOutcome;
}

export interface DungeonEvent {
  id: string;
  title: string;
  description: string;
  isBoss?: boolean;
  minFloor?: number;
  choices: [ChoiceOption, ChoiceOption, ChoiceOption];
}

export interface RelicDef {
  id: string;
  name: string;
  description: string;
  effectType: string;
  value?: number;
}

export type ClassId = "WARRIOR" | "ROGUE" | "MAGE";

export interface ClassDef {
  id: ClassId;
  name: string;
  summary: string;
  maxHp: number;
  stats: Record<Exclude<StatKey, "NONE">, number>;
  boosts: number;
  gold: number;
  startRelics: number;
}

export interface RollState {
  choiceId: string;
  stat: StatKey;
  dc: number;
  rawDie: number;
  effectiveDie: number;
  statMod: number;
  relicMod: number;
  boostApplied: number;
  boostUsed: boolean;
  total: number;
  isCrit: boolean;
  isFumble: boolean;
  success: boolean;
  floorApplied: boolean;
  fumbleGuarded: boolean;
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
  gainedRelicId?: string;
  ending?: EndingInfo;
  roll?: RollState | null;
  log: string;
}

export type DungeonPhase =
  | "encounter"
  | "relic-pick"
  | "resolved"
  | "ending"
  | "gameover";

export interface DungeonRunState {
  v: 2;
  seed: number;
  classId: ClassId;
  floor: number;
  hp: number;
  maxHp: number;
  gold: number;
  stats: Record<Exclude<StatKey, "NONE">, number>;
  boosts: number;
  relics: string[];
  recentEventIds: string[];
  currentEventId: string;
  phase: DungeonPhase;
  roll: RollState | null;
  pendingRelicChoices: string[];
  lastResult: ResolutionRecord | null;
  ending: EndingInfo | null;
  history: string[];
  successes: number;
  crits: number;
}

export interface DungeonBlob {
  v: 2;
  run: DungeonRunState | null;
  endings: string[];
}
