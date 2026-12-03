/** No-limit Texas hold'em. Pure rules, side pots, and a local AI. */

export type Suit = 0 | 1 | 2 | 3;
export type Card = { r: number; s: Suit };
export type Street = "preflop" | "flop" | "turn" | "river";
export type Difficulty = "easy" | "normal";
export type Personality = "tight" | "loose" | "tricky";

export type Action =
  | { type: "fold" }
  | { type: "check" }
  | { type: "call" }
  | { type: "raise"; to: number };

export type Seat = {
  id: number;
  name: string;
  human: boolean;
  personality: Personality;
  stack: number;
  hole: [Card, Card] | null;
  folded: boolean;
  allIn: boolean;
  streetBet: number;
  committed: number;
  needsAction: boolean;
};

export type Pot = { amount: number; eligible: number[] };

export type Award = { seat: number; amount: number; hand: string };

export type PokerState = {
  v: 1;
  phase: "setup" | "bet" | "showdown" | "between" | "over";
  difficulty: Difficulty;
  opponents: number;
  seed: number;
  seats: Seat[];
  button: number;
  street: Street;
  board: Card[];
  deck: Card[];
  pot: number;
  currentBet: number;
  minRaise: number;
  toAct: number | null;
  sb: number;
  bb: number;
  handNo: number;
  message: string;
  log: string[];
  awards: Award[];
  revealed: boolean;
  runout: boolean;
};

export const SB = 10;
export const BB = 20;
export const START_STACK = 1000;

/** Chips a seat still owns. Blinds stay in the peak until the hand pays out. */
export function heldChips(phase: PokerState["phase"], stack: number, committed: number) {
  return phase === "bet" ? stack + committed : stack;
}

export const SUIT_NAME = ["스페이드", "하트", "다이아", "클럽"] as const;
const RANK_NAME = ["", "", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];

export const AI_CAST: { name: string; personality: Personality; blurb: string }[] = [
  { name: "타이트 김", personality: "tight", blurb: "약한 패는 바로 접고, 강한 패만 키워요" },
  { name: "루즈 박", personality: "loose", blurb: "많이 보고, 가끔 허풍을 쳐요" },
  { name: "트릭 이", personality: "tricky", blurb: "포지션을 보고 블러프와 밸류를 섞어요" },
];

export function cardName(card: Card) {
  return `${RANK_NAME[card.r]}${["♠", "♥", "♦", "♣"][card.s]}`;
}

export function handTitle(rank: number[]) {
  const names = ["하이카드", "원페어", "투페어", "트리플", "스트레이트", "플러시", "풀하우스", "포카드", "스트레이트 플러시"];
  return names[rank[0]] ?? "패";
}

export function freshDeck(): Card[] {
  const cards: Card[] = [];
  for (let s = 0; s < 4; s += 1) {
    for (let r = 2; r <= 14; r += 1) cards.push({ r, s: s as Suit });
  }
  return cards;
}

export function shuffle<T>(items: T[], rnd: () => number) {
  const next = items.slice();
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = next[i];
    next[i] = next[j];
    next[j] = tmp;
  }
  return next;
}

/** Best 5-card class. Index 0 is the category, the rest are kickers, high to low. */
export function rankFive(cards: Card[]): number[] {
  const count = new Map<number, number>();
  for (const card of cards) count.set(card.r, (count.get(card.r) ?? 0) + 1);
  const groups = [...count.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const flush = cards.every((card) => card.s === cards[0].s);
  const ranksDesc = [...count.keys()].sort((a, b) => b - a);
  let straightHigh = 0;
  if (count.size === 5) {
    const high = ranksDesc[0];
    const low = ranksDesc[ranksDesc.length - 1];
    if (high - low === 4) straightHigh = high;
    if ([14, 5, 4, 3, 2].every((rank) => count.has(rank))) straightHigh = 5;
  }
  if (flush && straightHigh) return [8, straightHigh];
  if (groups[0][1] === 4) return [7, groups[0][0], groups[1][0]];
  if (groups[0][1] === 3 && groups[1][1] === 2) return [6, groups[0][0], groups[1][0]];
  if (flush) return [5, ...ranksDesc];
  if (straightHigh) return [4, straightHigh];
  if (groups[0][1] === 3) return [3, groups[0][0], ...groups.slice(1).map((group) => group[0])];
  if (groups[0][1] === 2 && groups[1][1] === 2) {
    const highPair = Math.max(groups[0][0], groups[1][0]);
    const lowPair = Math.min(groups[0][0], groups[1][0]);
    return [2, highPair, lowPair, groups[2][0]];
  }
  if (groups[0][1] === 2) return [1, groups[0][0], ...groups.slice(1).map((group) => group[0])];
  return [0, ...ranksDesc];
}

export function bestHand(cards: Card[]): number[] {
  if (cards.length <= 5) return rankFive(cards);
  let best: number[] | null = null;
  const pick = (start: number, chosen: Card[]) => {
    if (chosen.length === 5) {
      const rank = rankFive(chosen);
      if (!best || compareRanks(rank, best) > 0) best = rank;
      return;
    }
    for (let i = start; i <= cards.length - (5 - chosen.length); i += 1) {
      chosen.push(cards[i]);
      pick(i + 1, chosen);
      chosen.pop();
    }
  };
  pick(0, []);
  return best ?? [0];
}

export function compareRanks(a: number[], b: number[]) {
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff) return diff;
  }
  return 0;
}

/** Layers of the pot. A player is eligible for a layer they fully matched and did not fold. */
export function buildPots(committed: number[], folded: boolean[]): Pot[] {
  const levels = [...new Set(committed.filter((amount) => amount > 0))].sort((a, b) => a - b);
  const pots: Pot[] = [];
  let previous = 0;
  for (const level of levels) {
    const involved = committed.map((amount, index) => (amount >= level ? index : -1)).filter((index) => index >= 0);
    const amount = (level - previous) * involved.length;
    const eligible = involved.filter((index) => !folded[index]);
    if (amount > 0 && eligible.length) pots.push({ amount, eligible });
    else if (amount > 0 && pots.length) pots[pots.length - 1].amount += amount;
    else if (amount > 0) pots.push({ amount, eligible: [] });
    previous = level;
  }
  return pots.filter((pot) => pot.amount > 0 && pot.eligible.length > 0);
}

/** Split each pot. Odd chips go to the first eligible seat left of the button. */
export function awardPots(pots: Pot[], ranks: (number[] | null)[], button: number): number[] {
  const won = ranks.map(() => 0);
  const seatCount = ranks.length;
  for (const pot of pots) {
    let best: number[] | null = null;
    const winners: number[] = [];
    for (const seat of pot.eligible) {
      const rank = ranks[seat];
      if (!rank) continue;
      if (!best || compareRanks(rank, best) > 0) {
        best = rank;
        winners.length = 0;
        winners.push(seat);
      } else if (compareRanks(rank, best) === 0) winners.push(seat);
    }
    if (!winners.length) continue;
    winners.sort((a, b) => ((a - button - 1 + seatCount) % seatCount) - ((b - button - 1 + seatCount) % seatCount));
    const share = Math.floor(pot.amount / winners.length);
    let odd = pot.amount - share * winners.length;
    for (const seat of winners) {
      won[seat] += share + (odd > 0 ? 1 : 0);
      if (odd > 0) odd -= 1;
    }
  }
  return won;
}

function draw(deck: Card[], count: number) {
  return deck.splice(0, count);
}

function nextLive(seats: Seat[], from: number, includeAllIn: boolean) {
  for (let step = 1; step <= seats.length; step += 1) {
    const index = (from + step) % seats.length;
    const seat = seats[index];
    if (seat.folded) continue;
    if (!includeAllIn && (seat.allIn || seat.stack === 0)) continue;
    return index;
  }
  return null;
}

function contenders(seats: Seat[]) {
  return seats.filter((seat) => !seat.folded);
}

function matched(seats: Seat[]) {
  const live = seats.filter((seat) => !seat.folded && !seat.allIn && seat.stack > 0);
  if (!live.length) return true;
  const target = Math.max(...seats.filter((seat) => !seat.folded).map((seat) => seat.streetBet));
  return live.every((seat) => !seat.needsAction && seat.streetBet === target);
}

function pushLog(state: PokerState, line: string) {
  state.log = [line, ...state.log].slice(0, 8);
  state.message = line;
}

function post(seat: Seat, amount: number) {
  const pay = Math.min(seat.stack, amount);
  seat.stack -= pay;
  seat.streetBet += pay;
  seat.committed += pay;
  if (seat.stack === 0) seat.allIn = true;
  return pay;
}

export function createMatch(opponents: number, difficulty: Difficulty, seed: number): PokerState {
  const count = Math.max(1, Math.min(3, opponents));
  const seats: Seat[] = [
    { id: 0, name: "나", human: true, personality: "tight", stack: START_STACK, hole: null, folded: false, allIn: false, streetBet: 0, committed: 0, needsAction: false },
    ...AI_CAST.slice(0, count).map((ai, index) => ({
      id: index + 1,
      name: ai.name,
      human: false,
      personality: ai.personality,
      stack: START_STACK,
      hole: null,
      folded: false,
      allIn: false,
      streetBet: 0,
      committed: 0,
      needsAction: false,
    })),
  ];
  const state: PokerState = {
    v: 1,
    phase: "between",
    difficulty,
    opponents: count,
    seed,
    seats,
    button: seats.length - 1,
    street: "preflop",
    board: [],
    deck: [],
    pot: 0,
    currentBet: 0,
    minRaise: BB,
    toAct: null,
    sb: SB,
    bb: BB,
    handNo: 0,
    message: "자리에 앉았습니다",
    log: [],
    awards: [],
    revealed: false,
    runout: false,
  };
  return dealHand(state, seed);
}

export function dealHand(previous: PokerState, seed: number): PokerState {
  const humanStack = previous.seats[0]?.stack ?? 0;
  const otherStacks = previous.seats.slice(1).reduce((sum, seat) => sum + seat.stack, 0);
  if (humanStack <= 0 || otherStacks <= 0) {
    return {
      ...previous,
      phase: "over",
      toAct: null,
      message: humanStack > 0 ? "테이블의 칩을 모두 가져왔어요" : "칩이 떨어졌어요",
    };
  }
  const seats: Seat[] = previous.seats.map((seat) => ({
    ...seat,
    hole: null,
    folded: seat.stack <= 0,
    allIn: false,
    streetBet: 0,
    committed: 0,
    needsAction: false,
  }));
  const solvent = seats.filter((seat) => seat.stack > 0);
  if (solvent.length < 2) {
    const human = seats[0].stack;
    const richest = Math.max(...seats.map((seat) => seat.stack));
    return {
      ...previous,
      seats,
      phase: "over",
      toAct: null,
      message: human >= richest && human > 0 ? "테이블의 칩을 모두 가져왔어요" : "칩이 떨어졌어요",
    };
  }
  let button = previous.button;
  for (let step = 0; step < seats.length; step += 1) {
    button = (button + 1) % seats.length;
    if (seats[button].stack > 0) break;
  }
  const deck = shuffle(freshDeck(), mulberry(seed));
  for (const seat of seats) {
    if (seat.stack <= 0) continue;
    const cards = draw(deck, 2) as [Card, Card];
    seat.hole = cards;
    seat.folded = false;
  }
  const headsUp = solvent.length === 2;
  const sbIndex = headsUp ? button : skipBroke(seats, button);
  const bbIndex = skipBroke(seats, sbIndex);
  post(seats[sbIndex], SB);
  post(seats[bbIndex], BB);
  const currentBet = Math.max(...seats.map((seat) => seat.streetBet));
  for (const seat of seats) {
    if (seat.folded || seat.allIn || seat.stack <= 0) seat.needsAction = false;
    else seat.needsAction = true;
  }
  const first = headsUp ? button : skipBroke(seats, bbIndex);
  const state: PokerState = {
    ...previous,
    phase: "bet",
    seed,
    seats,
    button,
    street: "preflop",
    board: [],
    deck,
    pot: seats.reduce((sum, seat) => sum + seat.committed, 0),
    currentBet,
    minRaise: BB,
    toAct: seats[first].allIn ? nextLive(seats, first, false) : first,
    handNo: previous.handNo + 1,
    awards: [],
    revealed: false,
    message: `${seats[sbIndex].name} 스몰, ${seats[bbIndex].name} 빅`,
    log: [`핸드 ${previous.handNo + 1}`],
    runout: false,
  };
  return state;
}

function skipBroke(seats: Seat[], from: number) {
  for (let step = 1; step <= seats.length; step += 1) {
    const index = (from + step) % seats.length;
    if (seats[index].stack > 0 || seats[index].committed > 0) return index;
  }
  return (from + 1) % seats.length;
}

function mulberry(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function legalActions(state: PokerState, seatId: number): Action[] {
  if (state.phase !== "bet" || state.toAct !== seatId) return [];
  const seat = state.seats[seatId];
  if (!seat || seat.folded || seat.allIn) return [];
  const actions: Action[] = [{ type: "fold" }];
  const owe = state.currentBet - seat.streetBet;
  if (owe <= 0) actions.push({ type: "check" });
  else actions.push({ type: "call" });
  const minTo = Math.min(seat.streetBet + seat.stack, state.currentBet + state.minRaise);
  if (seat.stack > owe) actions.push({ type: "raise", to: minTo });
  return actions;
}

export function raiseBounds(state: PokerState, seatId: number) {
  const seat = state.seats[seatId];
  const maxTo = seat.streetBet + seat.stack;
  const minTo = Math.min(maxTo, Math.max(state.currentBet + state.minRaise, state.currentBet + state.bb));
  const owe = Math.max(0, state.currentBet - seat.streetBet);
  const pot = state.pot + owe;
  const half = Math.min(maxTo, state.currentBet + Math.floor((pot + owe) / 2));
  const potTo = Math.min(maxTo, state.currentBet + pot + owe);
  return { minTo, maxTo, half: Math.max(minTo, half), pot: Math.max(minTo, potTo) };
}

export function applyAction(state: PokerState, action: Action): PokerState {
  if (state.phase !== "bet" || state.toAct == null) return state;
  const actor = state.toAct;
  const next = structuredClone(state) as PokerState;
  const seat = next.seats[actor];
  if (!seat || seat.folded || seat.allIn) return state;
  const owe = next.currentBet - seat.streetBet;
  if (action.type === "fold") {
    seat.folded = true;
    seat.needsAction = false;
    pushLog(next, `${seat.name} 폴드`);
  } else if (action.type === "check") {
    if (owe > 0) return state;
    seat.needsAction = false;
    pushLog(next, `${seat.name} 체크`);
  } else if (action.type === "call") {
    const pay = Math.min(seat.stack, Math.max(0, owe));
    post(seat, pay);
    seat.needsAction = false;
    pushLog(next, pay >= owe && owe > 0 ? `${seat.name} 콜 ${pay}` : pay > 0 ? `${seat.name} 올인 ${pay}` : `${seat.name} 체크`);
  } else {
    const bounds = raiseBounds(next, seat.id);
    const target = Math.max(bounds.minTo, Math.min(bounds.maxTo, Math.floor(action.to)));
    const added = target - seat.streetBet;
    if (added <= 0) return state;
    const raiseSize = target - next.currentBet;
    const full = raiseSize >= next.minRaise;
    post(seat, added);
    if (target > next.currentBet && full) {
      next.minRaise = raiseSize;
      next.currentBet = target;
      for (const other of next.seats) {
        if (other.id !== seat.id && !other.folded && !other.allIn && other.stack > 0) other.needsAction = true;
      }
    } else if (target > next.currentBet) {
      next.currentBet = target;
    }
    seat.needsAction = false;
    pushLog(next, seat.allIn ? `${seat.name} 올인 ${seat.committed}` : `${seat.name} 레이즈 ${target}`);
  }
  next.pot = next.seats.reduce((sum, item) => sum + item.committed, 0);
  return advance(next);
}

function advance(state: PokerState): PokerState {
  const live = contenders(state.seats);
  if (live.length <= 1) return finishFold(state, live[0]);
  if (!matched(state.seats)) {
    const from = state.toAct ?? state.button;
    state.toAct = nextLive(state.seats, from, false);
    if (state.toAct == null) return runBoard(state);
    return state;
  }
  return runBoard(state);
}

function finishFold(state: PokerState, winner: Seat | undefined): PokerState {
  if (!winner) return { ...state, phase: "over", toAct: null };
  winner.stack += state.pot;
  return {
    ...state,
    phase: "between",
    toAct: null,
    revealed: false,
    awards: [{ seat: winner.id, amount: state.pot, hand: "폴드 승" }],
    message: `${winner.name}이 팟 ${state.pot}을 가져갑니다`,
  };
}

function runBoard(state: PokerState): PokerState {
  const streets: Street[] = ["preflop", "flop", "turn", "river"];
  const index = streets.indexOf(state.street);
  if (index < streets.length - 1) {
    const nextStreet = streets[index + 1];
    const count = nextStreet === "flop" ? 3 : 1;
    state.board = [...state.board, ...draw(state.deck, count)];
    state.street = nextStreet;
    for (const seat of state.seats) seat.streetBet = 0;
    state.currentBet = 0;
    state.minRaise = state.bb;
    const canBet = state.seats.filter((seat) => !seat.folded && !seat.allIn && seat.stack > 0).length;
    pushLog(state, streetName(nextStreet));
    if (canBet <= 1) {
      state.toAct = null;
      state.runout = true;
      state.phase = "bet";
      return state;
    }
    for (const seat of state.seats) seat.needsAction = !seat.folded && !seat.allIn && seat.stack > 0;
    state.runout = false;
    state.toAct = nextLive(state.seats, state.button, false);
    return state;
  }
  return showdown(state);
}

export function continueRunout(state: PokerState) {
  if (!state.runout || state.phase !== "bet") return state;
  const next = structuredClone(state) as PokerState;
  if (next.street === "river") return showdown(next);
  return runBoard(next);
}

function streetName(street: Street) {
  if (street === "flop") return "플랍";
  if (street === "turn") return "턴";
  if (street === "river") return "리버";
  return "프리플랍";
}

function showdown(state: PokerState): PokerState {
  const ranks = state.seats.map((seat) => (seat.folded || !seat.hole ? null : bestHand([...seat.hole, ...state.board])));
  const pots = buildPots(state.seats.map((seat) => seat.committed), state.seats.map((seat) => seat.folded));
  const won = awardPots(pots, ranks, state.button);
  const awards: Award[] = [];
  won.forEach((amount, seat) => {
    if (!amount) return;
    state.seats[seat].stack += amount;
    awards.push({ seat, amount, hand: ranks[seat] ? handTitle(ranks[seat]) : "" });
  });
  const lead = [...awards].sort((a, b) => b.amount - a.amount)[0];
  return {
    ...state,
    phase: "showdown",
    toAct: null,
    revealed: true,
    awards,
    pot: pots.reduce((sum, pot) => sum + pot.amount, 0),
    message: lead ? `${state.seats[lead.seat].name} ${lead.hand} · +${lead.amount}` : "쇼다운",
  };
}

export function equity(hole: [Card, Card], board: Card[], opponents: number, trials: number, rnd: () => number) {
  const used = new Set([...hole, ...board].map((card) => card.r * 4 + card.s));
  const rest = freshDeck().filter((card) => !used.has(card.r * 4 + card.s));
  const needBoard = 5 - board.length;
  let score = 0;
  const n = Math.max(1, opponents);
  for (let trial = 0; trial < trials; trial += 1) {
    const bag = shuffle(rest, rnd);
    const fullBoard = [...board, ...bag.slice(0, needBoard)];
    let cursor = needBoard;
    const hero = bestHand([...hole, ...fullBoard]);
    let wins = 0;
    let ties = 0;
    for (let opp = 0; opp < n; opp += 1) {
      const cards = [bag[cursor], bag[cursor + 1]] as [Card, Card];
      cursor += 2;
      const rank = bestHand([...cards, ...fullBoard]);
      const cmp = compareRanks(hero, rank);
      if (cmp > 0) wins += 1;
      else if (cmp === 0) ties += 1;
    }
    if (wins === n) score += 1;
    else if (wins + ties === n) score += 0.5;
  }
  return score / trials;
}

export function chooseAction(state: PokerState, rnd: () => number): Action {
  const seat = state.seats[state.toAct ?? -1];
  if (!seat?.hole) return { type: "fold" };
  const owe = Math.max(0, state.currentBet - seat.streetBet);
  const bounds = raiseBounds(state, seat.id);
  const trials = state.difficulty === "easy" ? 48 : 140;
  const noise = state.difficulty === "easy" ? (rnd() - 0.5) * 0.28 : (rnd() - 0.5) * 0.08;
  let eq = equity(seat.hole, state.board, Math.max(1, contenders(state.seats).length - 1), trials, rnd) + noise;
  eq = Math.max(0, Math.min(1, eq));
  const potOdds = owe <= 0 ? 0 : owe / (state.pot + owe);
  const late = isLate(state, seat.id);
  const style = seat.personality;
  const foldMargin = style === "tight" ? 0.08 : style === "loose" ? -0.1 : late ? -0.02 : 0.06;
  const raiseAt = style === "tight" ? 0.66 : style === "loose" ? 0.5 : late ? 0.54 : 0.62;
  const bluffRate = state.difficulty === "easy" ? (style === "loose" ? 0.28 : 0.12) : style === "tight" ? 0.05 : style === "loose" ? 0.16 : late ? 0.14 : 0.06;
  if (owe <= 0 && eq < raiseAt && rnd() < bluffRate && bounds.maxTo > bounds.minTo) {
    return { type: "raise", to: bounds.half };
  }
  if (eq >= 0.78 && bounds.maxTo > seat.streetBet + owe) return { type: "raise", to: style === "tight" ? bounds.pot : bounds.maxTo };
  if (eq >= raiseAt && bounds.maxTo >= bounds.minTo && bounds.minTo > seat.streetBet) return { type: "raise", to: eq > 0.7 ? bounds.pot : bounds.half };
  if (owe <= 0) return { type: "check" };
  if (eq + 0.02 >= potOdds + Math.max(0, foldMargin) || (style !== "tight" && owe <= state.pot * 0.18 && eq > 0.22)) return { type: "call" };
  if (state.difficulty === "easy" && rnd() < 0.2) return { type: "call" };
  return { type: "fold" };
}

function isLate(state: PokerState, seatId: number) {
  const count = state.seats.length;
  if (count === 2) return state.street === "preflop" ? seatId !== state.button : seatId === state.button;
  if (state.street === "preflop") return seatId === (state.button + 2) % count;
  return seatId === state.button || seatId === (state.button + count - 1) % count;
}

export function continueHand(state: PokerState, seed: number) {
  return dealHand(state, seed);
}

export function rebuy(state: PokerState, seed: number) {
  const reset = {
    ...state,
    phase: "between" as const,
    seats: state.seats.map((seat) => ({ ...seat, stack: START_STACK })),
    handNo: 0,
    message: "칩을 다시 받았어요",
  };
  return dealHand(reset, seed);
}
