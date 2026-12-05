export type StatKey = "STR" | "DEX" | "INT" | "NONE";

export interface ChoiceOutcome {
  hpDelta?: number;
  goldDelta?: number;
  relicDrop?: boolean;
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
  rerolls: number;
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
  boostCount: number;
  total: number;
  isCrit: boolean;
  isFumble: boolean;
  success: boolean;
  floorApplied: boolean;
  fumbleGuarded: boolean;
  rerollUsed: number;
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
  gainedRelicId?: string;
  log: string;
}

export type DungeonPhase =
  | "encounter"
  | "rolled"
  | "relic-pick"
  | "resolved"
  | "victory"
  | "gameover";

export interface DungeonRunState {
  v: 1;
  seed: number;
  classId: ClassId;
  floor: number;
  maxFloor: number;
  hp: number;
  maxHp: number;
  gold: number;
  stats: Record<Exclude<StatKey, "NONE">, number>;
  rerolls: number;
  boosts: number;
  relics: string[];
  eventQueue: string[];
  currentEventId: string;
  phase: DungeonPhase;
  roll: RollState | null;
  pendingRelicChoices: string[];
  lastResult: ResolutionRecord | null;
  history: string[];
  clearedFloors: number;
  successes: number;
  crits: number;
}
