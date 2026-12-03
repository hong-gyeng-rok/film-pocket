export type CharacterId = "photo" | "brew" | "cat";
export type CardType = "attack" | "skill" | "power";
export type Rarity = "common" | "uncommon" | "rare";
export type Target = "enemy" | "all" | "self";
export type NodeType = "battle" | "elite" | "rest" | "shop" | "event" | "treasure" | "boss";
export type Phase = "map" | "combat" | "reward" | "rest" | "shop" | "event" | "treasure" | "win" | "dead";

export type Effect =
  | { op: "damage"; n: number }
  | { op: "hits"; n: number; d: number }
  | { op: "block"; n: number }
  | { op: "draw"; n: number }
  | { op: "strength"; n: number }
  | { op: "dex"; n: number }
  | { op: "weak"; n: number }
  | { op: "vuln"; n: number }
  | { op: "poison"; n: number }
  | { op: "energy"; n: number }
  | { op: "heal"; n: number }
  | { op: "thorns"; n: number }
  | { op: "expose"; n: number }
  | { op: "ferment"; n: number }
  | { op: "powerStr"; n: number }
  | { op: "powerDraw"; n: number }
  | { op: "powerPoison"; n: number }
  | { op: "powerEnergy"; n: number }
  | { op: "powerHarm"; n: number }
  | { op: "execute"; n: number };

export type CardDef = {
  id: string;
  name: string;
  type: CardType;
  rarity: Rarity;
  cost: number;
  costUp: number;
  target: Target;
  text: string;
  textUp: string;
  character?: CharacterId;
  exhaust?: boolean;
  effects: Effect[];
  up: Effect[];
};

export type CardInst = { uid: number; id: string; up: boolean };

export type Intent = {
  attack?: number;
  hits?: number;
  block?: number;
  weak?: number;
  vuln?: number;
  poison?: number;
  strength?: number;
};

export type EnemyDef = {
  id: string;
  name: string;
  hp: number;
  act: 1 | 2 | "both";
  kind: "normal" | "elite" | "boss";
  pattern: Intent[];
  phase2?: Intent[];
};

export type Unit = {
  hp: number;
  max: number;
  block: number;
  strength: number;
  dex: number;
  weak: number;
  vuln: number;
  poison: number;
  thorns: number;
};

export type EnemyState = Unit & {
  defId: string;
  intent: number;
  phased: boolean;
};

export type CombatState = {
  player: Unit;
  energy: number;
  energyMax: number;
  hand: CardInst[];
  draw: CardInst[];
  discard: CardInst[];
  exhaust: CardInst[];
  powers: CardInst[];
  enemies: EnemyState[];
  turn: number;
  exposure: number;
  ferment: number;
  attacked: boolean;
  poisonOnHit: number;
  extraDraw: number;
  selfHarm: number;
  strPerTurn: number;
  ghostReady: boolean;
  bellReady: boolean;
  firstTurn: boolean;
  bonusDamage: number;
  exposePerTurn: number;
  fermentPerTurn: number;
  log: string[];
};

export type MapNode = {
  id: string;
  act: 1 | 2;
  row: number;
  col: number;
  type: NodeType;
  edges: string[];
  cleared: boolean;
};

export type ShopOffer = { id: string; price: number };

export type ShopState = {
  cards: ShopOffer[];
  relics: ShopOffer[];
  potions: ShopOffer[];
  removePrice: number;
};

export type RunStats = {
  damage: number;
  healed: number;
  cardsPlayed: number;
  fights: number;
  elites: number;
};

export type RunState = {
  v: 2;
  seed: number;
  rng: number;
  character: CharacterId;
  ascension: number;
  act: 1 | 2;
  floor: number;
  hp: number;
  max: number;
  gold: number;
  deck: CardInst[];
  relics: string[];
  potions: (string | null)[];
  map: MapNode[];
  position: string | null;
  phase: Phase;
  combat: CombatState | null;
  rewardCards: string[];
  rewardRelic: string | null;
  rewardPotion: string | null;
  rewardGold: number;
  shop: ShopState | null;
  eventId: string | null;
  uid: number;
  removes: number;
  stats: RunStats;
  note: string;
};

export type MetaState = {
  wins: number;
  runs: number;
  bestFloor: number;
  ascensionUnlocked: number;
  cat: boolean;
  lastSeed: number;
};
