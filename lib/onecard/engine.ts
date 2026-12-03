/** Korean one-card house rules. Attack values stack, or a higher card can defend. */

import type { Card } from "@/lib/poker/engine";
import { freshDeck } from "@/lib/poker/engine";
import { shuffleWithSeed } from "@/lib/rng";

export type OneCard = Card & { joker?: boolean };
export type AttackMode = "stack" | "defend";

export type OneSeat = {
  id: number;
  name: string;
  human: boolean;
  hand: OneCard[];
  called: boolean;
};

export type OneState = {
  v: 1;
  phase: "play" | "suit" | "attack-choice" | "one-call" | "done";
  seats: OneSeat[];
  deck: OneCard[];
  discard: OneCard[];
  turn: number;
  dir: 1 | -1;
  pending: number;
  lastAttack: number;
  leadSuit: number | null;
  winner: number | null;
  message: string;
  seed: number;
  opponents: number;
  choice: number | null;
};

const NAMES = ["스킵 김", "리버스 박", "조커 이"];

export function attackValue(card: OneCard) {
  if (card.joker) return 7;
  if (card.r === 14 && card.s === 0) return 5;
  if (card.r === 14) return 3;
  if (card.r === 2) return 2;
  return 0;
}

/** Pending draw after a chain of stacks and defenses. A defend clears when the card is at least the last attack. */
export function attackChain(plays: { value: number; mode: AttackMode }[]) {
  let pending = 0;
  let last = 0;
  const steps: string[] = [];
  for (const play of plays) {
    if (play.mode === "defend" && last > 0 && play.value >= last) {
      pending = 0;
      last = 0;
      steps.push("defend");
      continue;
    }
    pending += play.value;
    last = play.value;
    steps.push("stack");
  }
  return { pending, last, steps };
}

function deckOf(seed: number) {
  const cards: OneCard[] = [
    ...freshDeck(),
    { r: 15, s: 0 as const, joker: true },
    { r: 15, s: 1 as const, joker: true },
  ];
  return shuffleWithSeed(cards, seed >>> 0);
}

function drawCards(state: OneState, count: number) {
  const taken: OneCard[] = [];
  for (let i = 0; i < count; i += 1) {
    if (!state.deck.length) {
      const top = state.discard.pop();
      const rest = shuffleWithSeed(state.discard, state.seed ^ (i + 1));
      state.deck = rest.items;
      state.seed = rest.seed;
      state.discard = top ? [top] : [];
    }
    const card = state.deck.pop();
    if (card) taken.push(card);
  }
  return taken;
}

export function createOne(opponents: number, seed: number): OneState {
  const count = Math.max(1, Math.min(3, opponents));
  const built = deckOf(seed);
  const seats: OneSeat[] = [
    { id: 0, name: "나", human: true, hand: [], called: false },
    ...NAMES.slice(0, count).map((name, index) => ({ id: index + 1, name, human: false, hand: [] as OneCard[], called: false })),
  ];
  const state: OneState = {
    v: 1,
    phase: "play",
    seats,
    deck: built.items,
    discard: [],
    turn: 0,
    dir: 1,
    pending: 0,
    lastAttack: 0,
    leadSuit: null,
    winner: null,
    message: "같은 무늬나 숫자. 2·A·♠A·조커는 공격",
    seed: built.seed,
    opponents: count,
    choice: null,
  };
  for (const seat of seats) seat.hand = drawCards(state, 7);
  const top = drawCards(state, 1)[0];
  if (top) state.discard.push(top);
  if (attackValue(top) > 0) {
    state.pending = attackValue(top);
    state.lastAttack = state.pending;
  }
  return state;
}

export function topCard(state: OneState) {
  return state.discard[state.discard.length - 1];
}

export function canPlay(card: OneCard, state: OneState) {
  if (state.phase !== "play" && state.phase !== "attack-choice") return false;
  const top = topCard(state);
  if (!top || card.joker) return true;
  if (state.leadSuit != null) return card.s === state.leadSuit;
  if (top.joker) return true;
  return card.r === top.r || card.s === top.s;
}

function nextIndex(state: OneState, from: number, skip = 0) {
  const size = state.seats.length;
  let cursor = from;
  for (let step = 0; step < 1 + skip; step += 1) cursor = (cursor + state.dir + size) % size;
  return cursor;
}

function punishMissedCall(state: OneState, seat: OneSeat) {
  if (seat.hand.length === 1 && !seat.called) {
    seat.hand.push(...drawCards(state, 2));
    seat.called = false;
    state.message = `${seat.name} 원카드 안 불러 2장`;
    return true;
  }
  return false;
}

export function callOne(state: OneState): OneState {
  if (state.phase !== "one-call" || state.turn !== 0) return state;
  const next = structuredClone(state);
  next.seats[0].called = true;
  next.phase = "play";
  next.turn = nextIndex(next, 0);
  next.message = "원카드";
  return next;
}

export function missOne(state: OneState): OneState {
  if (state.phase !== "one-call" || state.turn !== 0) return state;
  const next = structuredClone(state);
  next.seats[0].hand.push(...drawCards(next, 2));
  next.seats[0].called = false;
  next.phase = "play";
  next.turn = nextIndex(next, 0);
  next.message = "원카드를 놓쳐 2장";
  return next;
}

export function chooseSuit(state: OneState, suit: number): OneState {
  if (state.phase !== "suit" || state.turn !== 0) return state;
  const next = structuredClone(state);
  next.leadSuit = suit;
  next.message = "무늬를 바꿨습니다";
  if (next.seats[0].hand.length === 1 && !next.seats[0].called) {
    next.phase = "one-call";
    next.message = "원카드를 부르세요";
    return next;
  }
  next.phase = "play";
  next.turn = nextIndex(next, 0);
  return next;
}

export function playOne(state: OneState, index: number, mode?: AttackMode): OneState {
  if (state.winner != null || state.phase === "suit" || state.phase === "done") return state;
  if (state.turn !== 0) return state;
  const card = state.seats[0].hand[index];
  if (!card || !canPlay(card, state)) return state;
  const value = attackValue(card);
  if (value > 0 && state.pending > 0 && value >= state.lastAttack && !mode) {
    const next = structuredClone(state);
    next.phase = "attack-choice";
    next.choice = index;
    next.message = "쌓을까요, 막을까요";
    return next;
  }
  return resolvePlay(state, 0, index, mode ?? "stack");
}

export function drawOne(state: OneState): OneState {
  if (state.turn !== 0 || state.winner != null || state.phase === "suit") return state;
  const next = structuredClone(state);
  const seat = next.seats[0];
  punishMissedCall(next, seat);
  const count = Math.max(1, next.pending);
  seat.hand.push(...drawCards(next, count));
  seat.called = false;
  next.pending = 0;
  next.lastAttack = 0;
  next.turn = nextIndex(next, 0);
  next.phase = "play";
  next.message = count > 1 ? `${count}장을 받았습니다` : "한 장";
  return next;
}

function resolvePlay(state: OneState, seatId: number, index: number, mode: AttackMode): OneState {
  const next = structuredClone(state);
  const seat = next.seats[seatId];
  if (seat.hand.length === 1 && !seat.called && seatId !== next.turn) punishMissedCall(next, seat);
  const card = seat.hand[index];
  if (!card) return state;
  seat.hand.splice(index, 1);
  next.discard.push(card);
  next.choice = null;
  next.phase = "play";
  const value = attackValue(card);
  if (value > 0) {
    if (next.pending <= 0) {
      next.pending = value;
      next.lastAttack = value;
    } else if (mode === "defend" && value >= next.lastAttack) {
      next.pending = 0;
      next.lastAttack = 0;
      next.message = `${seat.name} 방어`;
    } else {
      next.pending += value;
      next.lastAttack = value;
      next.message = `${seat.name} 공격 +${value}`;
    }
  } else if (next.pending > 0 && !card.joker) {
    return state;
  } else {
    next.message = `${seat.name} 플레이`;
  }
  if (card.r !== 7) next.leadSuit = null;
  if (seat.hand.length === 0) {
    next.winner = seatId;
    next.phase = "done";
    next.message = `${seat.name} 승리`;
    return next;
  }
  if (card.r === 7 && !card.joker) {
    if (!seat.human) {
      const counts = [0, 0, 0, 0];
      for (const item of seat.hand) if (!item.joker && item.s < 4) counts[item.s] += 1;
      next.leadSuit = counts.indexOf(Math.max(...counts));
      if (seat.hand.length === 1) seat.called = true;
      next.turn = nextIndex(next, seatId);
      next.message = `${seat.name} 무늬 변경`;
      return next;
    }
    next.phase = "suit";
    next.turn = seatId;
    next.message = "바꿀 무늬를 고르세요";
    return next;
  }
  let skip = 0;
  if (card.r === 11 && !card.joker) skip = 1;
  if (card.r === 12 && !card.joker) {
    if (next.seats.length === 2) skip = 1;
    else next.dir = (next.dir * -1) as 1 | -1;
  }
  const extra = card.r === 13 && !card.joker && seat.hand.some((item) => canPlay(item, { ...next, phase: "play" }));
  if (extra) {
    next.turn = seatId;
    next.message = `${seat.name} 한 번 더`;
    return next;
  }
  if (seat.hand.length === 1 && seat.human && !seat.called) {
    next.phase = "one-call";
    next.turn = seatId;
    next.message = "원카드를 부르세요";
    return next;
  }
  if (seat.hand.length === 1 && !seat.human) {
    seat.called = true;
    next.message = `${seat.name} 원카드`;
  }
  next.turn = nextIndex(next, seatId, skip);
  return next;
}

function aiPick(state: OneState) {
  const seat = state.seats[state.turn];
  const legal = seat.hand.map((card, index) => ({ card, index })).filter((item) => canPlay(item.card, state) && (state.pending <= 0 || attackValue(item.card) > 0));
  if (!legal.length) return null;
  if (state.pending > 0) {
    const defense = legal.find((item) => attackValue(item.card) >= state.lastAttack);
    if (defense) return { index: defense.index, mode: "defend" as const };
    return { index: legal[0].index, mode: "stack" as const };
  }
  const calm = legal.find((item) => attackValue(item.card) === 0 && item.card.r !== 7);
  return { index: (calm ?? legal[0]).index, mode: "stack" as const };
}

export function aiOne(state: OneState): OneState {
  if (state.winner != null || state.turn === 0 || state.phase === "done") return state;
  let next = structuredClone(state);
  const seat = next.seats[next.turn];
  if (seat.hand.length === 1) seat.called = true;
  if (next.phase === "suit") return next;
  const before = seat.hand.length;
  if (before === 1 && !seat.called) punishMissedCall(next, seat);
  const pick = aiPick(next);
  if (!pick) {
    const count = Math.max(1, next.pending);
    seat.hand.push(...drawCards(next, count));
    seat.called = false;
    next.pending = 0;
    next.lastAttack = 0;
    next.turn = nextIndex(next, seat.id);
    next.message = `${seat.name} ${count}장`;
    return next;
  }
  next = resolvePlay(next, seat.id, pick.index, pick.mode);
  if (next.turn !== 0 && next.winner == null && next.phase === "play") return aiOne(next);
  return next;
}

export function humanOne(state: OneState, index: number, mode?: AttackMode) {
  return playOne(state, index, mode);
}
