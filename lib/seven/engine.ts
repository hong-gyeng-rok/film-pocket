/** Korean seven-card stud. Best five of seven reuses the hold'em evaluator. */

import { awardPots, bestHand, buildPots, compareRanks, freshDeck, handTitle, START_STACK, type Card, type Suit } from "@/lib/poker/engine";
import { shuffleWithSeed } from "@/lib/rng";

export type StudAction = "die" | "check" | "call" | "satgi" | "half";

export type StudCard = Card & { up: boolean };

export type StudSeat = {
  id: number;
  name: string;
  human: boolean;
  stack: number;
  cards: StudCard[];
  folded: boolean;
  allIn: boolean;
  streetBet: number;
  committed: number;
  needsAction: boolean;
};

export type StudState = {
  v: 1;
  phase: "discard" | "open" | "bet" | "between" | "over";
  opponents: number;
  seed: number;
  seats: StudSeat[];
  button: number;
  pot: number;
  currentBet: number;
  toAct: number | null;
  deck: Card[];
  unit: number;
  handNo: number;
  message: string;
  awards: { seat: number; amount: number; hand: string }[];
  peak: number;
};

export const STUD_UNIT = 10;

const NAMES = ["타이트 김", "루즈 박", "트릭 이"];

function clone<T>(value: T): T {
  return structuredClone(value);
}

function bare(card: StudCard): Card {
  return { r: card.r, s: card.s };
}

function post(seat: StudSeat, amount: number) {
  const pay = Math.min(seat.stack, Math.max(0, amount));
  seat.stack -= pay;
  seat.streetBet += pay;
  seat.committed += pay;
  if (seat.stack === 0) seat.allIn = true;
  return pay;
}

function syncPot(state: StudState) {
  state.pot = state.seats.reduce((sum, seat) => sum + seat.committed, 0);
}

function liveSeats(state: StudState) {
  return state.seats.filter((seat) => !seat.folded);
}

function showing(seat: StudSeat) {
  return seat.cards.filter((card) => card.up).map(bare);
}

function showRank(seat: StudSeat) {
  const up = showing(seat);
  if (up.length <= 1) return [0, up[0]?.r ?? 0, up[0]?.s ?? 0];
  return bestHand(up);
}

function firstActor(state: StudState) {
  const seats = state.seats.filter((seat) => !seat.folded && !seat.allIn && seat.stack > 0);
  if (!seats.length) return null;
  const order = (seat: StudSeat) => (seat.id - state.button - 1 + state.seats.length) % state.seats.length;
  return seats.slice().sort((a, b) => compareRanks(showRank(b), showRank(a)) || order(a) - order(b))[0].id;
}

function resetStreet(state: StudState) {
  for (const seat of state.seats) {
    seat.streetBet = 0;
    seat.needsAction = !seat.folded && !seat.allIn && seat.stack > 0;
  }
  state.currentBet = 0;
  state.toAct = firstActor(state);
  state.phase = state.toAct == null ? "bet" : "bet";
}

function dealOne(state: StudState) {
  for (const seat of state.seats) {
    if (seat.folded || seat.cards.length >= 7 || !state.deck.length) continue;
    const card = state.deck.pop();
    if (!card) continue;
    const up = seat.cards.length < 6;
    seat.cards.push({ ...card, up });
  }
}

function finishFold(state: StudState) {
  const winner = liveSeats(state)[0];
  if (!winner) {
    state.phase = "over";
    state.toAct = null;
    return state;
  }
  winner.stack += state.pot;
  state.awards = [{ seat: winner.id, amount: state.pot, hand: "다이 승" }];
  state.message = `${winner.name}이 팟 ${state.pot}을 가져갑니다`;
  state.phase = "between";
  state.toAct = null;
  state.pot = 0;
  for (const seat of state.seats) {
    seat.committed = 0;
    seat.streetBet = 0;
  }
  state.peak = Math.max(state.peak, state.seats[0].stack);
  return state;
}

function showdown(state: StudState) {
  const ranks = state.seats.map((seat) => (seat.folded || seat.cards.length < 5 ? null : bestHand(seat.cards.map(bare))));
  const pots = buildPots(
    state.seats.map((seat) => seat.committed),
    state.seats.map((seat) => seat.folded),
  );
  const won = awardPots(pots, ranks, state.button);
  state.awards = [];
  won.forEach((amount, seat) => {
    if (!amount) return;
    state.seats[seat].stack += amount;
    state.awards.push({ seat, amount, hand: ranks[seat] ? handTitle(ranks[seat]) : "" });
  });
  const lead = [...state.awards].sort((a, b) => b.amount - a.amount)[0];
  state.message = lead ? `${state.seats[lead.seat].name} ${lead.hand} · +${lead.amount}` : "쇼다운";
  state.phase = "between";
  state.toAct = null;
  state.pot = 0;
  for (const seat of state.seats) {
    seat.committed = 0;
    seat.streetBet = 0;
  }
  state.peak = Math.max(state.peak, state.seats[0].stack);
  return state;
}

function advance(state: StudState): StudState {
  if (liveSeats(state).length <= 1) return finishFold(state);
  const pending = state.seats.filter((seat) => !seat.folded && !seat.allIn && seat.stack > 0);
  const target = Math.max(0, ...state.seats.filter((seat) => !seat.folded).map((seat) => seat.streetBet));
  const matched = pending.every((seat) => !seat.needsAction && seat.streetBet === target);
  if (!matched) {
    const from = state.toAct ?? state.button;
    for (let step = 1; step <= state.seats.length; step += 1) {
      const index = (from + step) % state.seats.length;
      const seat = state.seats[index];
      if (!seat.folded && !seat.allIn && seat.stack > 0 && (seat.needsAction || seat.streetBet < target)) {
        state.toAct = index;
        return state;
      }
    }
  }
  const dealt = state.seats.find((seat) => !seat.folded)?.cards.length ?? 7;
  if (dealt >= 7 || !state.deck.length) return showdown(state);
  dealOne(state);
  const count = state.seats.find((seat) => !seat.folded)?.cards.length ?? dealt;
  state.message = count === 7 ? "마지막 카드는 덮여 있습니다" : `${count}장째, 오픈`;
  resetStreet(state);
  if (state.toAct == null) return showdown(state);
  return state;
}

function drawFour(deck: Card[], up = false): StudCard[] {
  return deck.splice(0, 4).map((card) => ({ ...card, up }));
}

export function createStud(opponents: number, seed: number): StudState {
  const count = Math.max(1, Math.min(3, opponents));
  const shuffled = shuffleWithSeed(freshDeck(), seed >>> 0);
  const deck = shuffled.items.slice();
  const seats: StudSeat[] = [
    { id: 0, name: "나", human: true, stack: START_STACK, cards: [], folded: false, allIn: false, streetBet: 0, committed: 0, needsAction: false },
    ...NAMES.slice(0, count).map((name, index) => ({
      id: index + 1,
      name,
      human: false,
      stack: START_STACK,
      cards: [] as StudCard[],
      folded: false,
      allIn: false,
      streetBet: 0,
      committed: 0,
      needsAction: false,
    })),
  ];
  for (const seat of seats) {
    post(seat, STUD_UNIT);
    seat.cards = drawFour(deck);
  }
  const state: StudState = {
    v: 1,
    phase: "discard",
    opponents: count,
    seed: shuffled.seed,
    seats,
    button: 0,
    pot: 0,
    currentBet: 0,
    toAct: 0,
    deck,
    unit: STUD_UNIT,
    handNo: 1,
    message: "4장 중 한 장을 버리세요",
    awards: [],
    peak: START_STACK,
  };
  syncPot(state);
  return state;
}

function aiDiscardIndex(cards: StudCard[]) {
  const ranks = new Map<number, number>();
  for (const card of cards) ranks.set(card.r, (ranks.get(card.r) ?? 0) + 1);
  let worst = 0;
  cards.forEach((card, index) => {
    const paired = (ranks.get(card.r) ?? 0) > 1;
    const other = cards[worst];
    const otherPaired = (ranks.get(other.r) ?? 0) > 1;
    if (paired !== otherPaired) {
      if (!paired && otherPaired) worst = index;
      return;
    }
    if (card.r < cards[worst].r || (card.r === cards[worst].r && card.s < cards[worst].s)) worst = index;
  });
  return worst;
}

function aiOpenIndex(cards: StudCard[]) {
  let best = 0;
  cards.forEach((card, index) => {
    if (card.r > cards[best].r || (card.r === cards[best].r && card.s > cards[best].s)) best = index;
  });
  return best;
}

export function discardStud(state: StudState, index: number): StudState {
  if (state.phase !== "discard") return state;
  const human = state.seats[0];
  if (index < 0 || index >= human.cards.length) return state;
  const next = clone(state);
  next.seats[0].cards.splice(index, 1);
  for (const seat of next.seats.slice(1)) {
    seat.cards.splice(aiDiscardIndex(seat.cards), 1);
  }
  next.phase = "open";
  next.message = "남은 세 장 중 한 장을 오픈하세요";
  return next;
}

export function openStud(state: StudState, index: number): StudState {
  if (state.phase !== "open") return state;
  const human = state.seats[0];
  if (index < 0 || index >= human.cards.length) return state;
  const next = clone(state);
  next.seats[0].cards[index].up = true;
  for (const seat of next.seats.slice(1)) seat.cards[aiOpenIndex(seat.cards)].up = true;
  next.message = "오픈 베팅";
  resetStreet(next);
  syncPot(next);
  return next.toAct == null ? showdown(next) : next;
}

export function legalStud(state: StudState, seatId: number): StudAction[] {
  if (state.phase !== "bet" || state.toAct !== seatId) return [];
  const seat = state.seats[seatId];
  if (!seat || seat.folded || seat.allIn) return [];
  const owed = state.currentBet - seat.streetBet;
  const actions: StudAction[] = ["die"];
  if (owed <= 0) actions.push("check");
  else actions.push("call");
  if (seat.stack > owed) {
    actions.push("satgi");
    actions.push("half");
  }
  return actions;
}

export function halfRaise(state: StudState, seatId: number) {
  const seat = state.seats[seatId];
  const owed = Math.max(0, state.currentBet - seat.streetBet);
  return Math.max(state.unit, Math.floor((state.pot + owed) / 2));
}

export function applyStud(state: StudState, action: StudAction): StudState {
  if (state.phase !== "bet" || state.toAct == null) return state;
  if (!legalStud(state, state.toAct).includes(action)) return state;
  const next = clone(state);
  const seat = next.seats[next.toAct ?? 0];
  const owed = Math.max(0, next.currentBet - seat.streetBet);
  if (action === "die") {
    seat.folded = true;
    seat.needsAction = false;
    next.message = `${seat.name} 다이`;
  } else if (action === "check") {
    seat.needsAction = false;
    next.message = `${seat.name} 체크`;
  } else if (action === "call") {
    post(seat, owed);
    seat.needsAction = false;
    next.message = `${seat.name} 콜`;
  } else {
    const raise = action === "satgi" ? next.unit : halfRaise(next, seat.id);
    const target = action === "satgi" && next.currentBet === 0 ? next.unit : next.currentBet + raise;
    post(seat, Math.max(0, target - seat.streetBet));
    if (seat.streetBet > next.currentBet) {
      next.currentBet = seat.streetBet;
      for (const other of next.seats) {
        if (other.id !== seat.id && !other.folded && !other.allIn && other.stack > 0) other.needsAction = true;
      }
    }
    seat.needsAction = false;
    next.message = action === "satgi" ? `${seat.name} 삿기` : `${seat.name} 하프`;
  }
  syncPot(next);
  return advance(next);
}

export function aiStud(state: StudState, rnd: () => number = Math.random): StudState {
  if (state.phase !== "bet" || state.toAct == null || state.seats[state.toAct].human) return state;
  const seat = state.seats[state.toAct];
  const rank = bestHand(seat.cards.map(bare));
  const power = rank[0] + (rank[1] ?? 0) / 20;
  const owed = Math.max(0, state.currentBet - seat.streetBet);
  const pressure = owed / Math.max(1, seat.stack + owed);
  let action: StudAction = "check";
  if (owed <= 0) action = power >= 4 ? "half" : power >= 1 || rnd() < 0.3 ? "satgi" : "check";
  else if (power >= 5) action = "half";
  else if (power < 1 && pressure > 0.4) action = "die";
  else action = power >= 3 && rnd() < 0.45 ? "half" : "call";
  const legal = legalStud(state, seat.id);
  if (!legal.includes(action)) action = legal.includes("call") ? "call" : legal.includes("check") ? "check" : "die";
  return applyStud(state, action);
}

export function nextStud(state: StudState, seed: number): StudState {
  const richest = Math.max(...state.seats.map((seat) => seat.stack));
  if (state.seats[0].stack <= 0 || state.seats.slice(1).every((seat) => seat.stack <= 0)) {
    return { ...state, phase: "over", toAct: null, message: state.seats[0].stack >= richest && state.seats[0].stack > 0 ? "칩을 모두 가져왔어요" : "칩이 떨어졌어요" };
  }
  const carried = state.seats.map((seat) => seat.stack);
  const peak = state.peak;
  const dealt = createStud(state.opponents, seed);
  dealt.seats.forEach((seat, index) => {
    const stack = carried[index] ?? START_STACK;
    seat.stack = stack;
    post(seat, STUD_UNIT);
  });
  dealt.handNo = state.handNo + 1;
  dealt.button = (state.button + 1) % dealt.seats.length;
  dealt.peak = Math.max(peak, dealt.seats[0].stack + STUD_UNIT);
  syncPot(dealt);
  return dealt;
}

export function rebuyStud(state: StudState, seed: number) {
  const fresh = createStud(state.opponents, seed);
  fresh.peak = START_STACK;
  return fresh;
}

export function studBest(cards: StudCard[]) {
  return bestHand(cards.map(bare));
}

export function cardLabel(card: Card) {
  const ranks = ["", "", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
  return `${ranks[card.r]}${["♠", "♥", "♦", "♣"][card.s as Suit]}`;
}
