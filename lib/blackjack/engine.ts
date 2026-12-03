/** Blackjack against the dealer. Dealer stands on soft 17. Blackjack pays 3:2. */

import type { Card, Suit } from "@/lib/poker/engine";
import { freshDeck, START_STACK } from "@/lib/poker/engine";
import { shuffleWithSeed } from "@/lib/rng";

export type BjCard = Card;
export type BjAction = "hit" | "stand" | "double" | "split";

export type BjHand = {
  cards: BjCard[];
  bet: number;
  done: boolean;
  doubled: boolean;
  splitAces: boolean;
};

export type BjSeat = {
  id: number;
  name: string;
  human: boolean;
  chips: number;
  hands: BjHand[];
  insurance: number;
  focus: number;
};

export type BjState = {
  v: 1;
  phase: "bet" | "insurance" | "act" | "dealer" | "done" | "over";
  mates: number;
  seed: number;
  shoe: BjCard[];
  seats: BjSeat[];
  dealer: BjCard[];
  hideHole: boolean;
  turn: number;
  message: string;
  peak: number;
  bet: number;
};

export const BJ_BET = 100;

export function totals(cards: BjCard[]) {
  let sum = 0;
  let aces = 0;
  for (const card of cards) {
    if (card.r === 14) {
      aces += 1;
      sum += 11;
    } else sum += Math.min(10, card.r);
  }
  let softAces = aces;
  while (sum > 21 && softAces > 0) {
    sum -= 10;
    softAces -= 1;
  }
  return { total: sum, soft: softAces > 0 && sum <= 21, bust: sum > 21 };
}

export function isBlackjack(cards: BjCard[]) {
  return cards.length === 2 && totals(cards).total === 21;
}

/** Dealer stands on soft 17 and on every hard 17 or better. */
export function dealerHits(cards: BjCard[]) {
  const hand = totals(cards);
  return !hand.bust && hand.total < 17;
}

/**
 * Net chips for one hand. Insurance is settled separately:
 * a winning insurance bet returns 2:1 profit.
 */
export function handPayout(outcome: "blackjack" | "win" | "push" | "lose", bet: number) {
  if (outcome === "blackjack") return Math.floor((bet * 3) / 2);
  if (outcome === "win") return bet;
  if (outcome === "lose") return -bet;
  return 0;
}

export function insurancePayout(bet: number, won: boolean) {
  return won ? bet * 2 : -bet;
}

function shoeOf(seed: number) {
  const cards = [...freshDeck(), ...freshDeck(), ...freshDeck(), ...freshDeck()];
  return shuffleWithSeed(cards, seed >>> 0);
}

function draw(state: BjState): BjCard {
  if (state.shoe.length < 20) {
    const next = shoeOf(state.seed ^ 0x9e3779b9);
    state.shoe = next.items;
    state.seed = next.seed;
  }
  return state.shoe.pop() as BjCard;
}

function makeSeat(id: number, name: string, human: boolean, chips: number): BjSeat {
  return { id, name, human, chips, hands: [], insurance: 0, focus: 0 };
}

export function createBlackjack(mates: number, seed: number, chips = START_STACK): BjState {
  const count = Math.max(0, Math.min(3, mates));
  const shoe = shoeOf(seed);
  const names = ["기본 김", "기본 박", "기본 이"];
  return {
    v: 1,
    phase: "bet",
    mates: count,
    seed: shoe.seed,
    shoe: shoe.items,
    seats: [
      makeSeat(0, "나", true, chips),
      ...names.slice(0, count).map((name, index) => makeSeat(index + 1, name, false, chips)),
    ],
    dealer: [],
    hideHole: true,
    turn: 0,
    message: "베팅하고 딜하세요",
    peak: chips,
    bet: BJ_BET,
  };
}

function upValue(card: BjCard) {
  return card.r === 14 ? 11 : Math.min(10, card.r);
}

export function basicAction(cards: BjCard[], dealerUp: BjCard, allow: { double: boolean; split: boolean }): BjAction {
  const up = upValue(dealerUp);
  const pair = cards.length === 2 && Math.min(10, cards[0].r) === Math.min(10, cards[1].r);
  if (allow.split && pair) {
    const rank = Math.min(10, cards[0].r);
    const split =
      rank === 11 || rank === 8 ||
      (rank === 9 && up !== 7 && up !== 10 && up !== 11) ||
      ((rank === 2 || rank === 3 || rank === 7) && up >= 2 && up <= 7) ||
      (rank === 6 && up >= 2 && up <= 6) ||
      (rank === 4 && (up === 5 || up === 6));
    if (split) return "split";
  }
  const hand = totals(cards);
  if (hand.soft && cards.length === 2) {
    if (hand.total >= 19) return "stand";
    if (hand.total === 18) {
      if (allow.double && up >= 3 && up <= 6) return "double";
      if (up >= 9) return "hit";
      return "stand";
    }
    if (allow.double && hand.total >= 13 && hand.total <= 17 && up >= 4 && up <= 6 && !(hand.total >= 15 && up === 4 && hand.total < 15)) {
      if ((hand.total === 13 || hand.total === 14) && (up === 5 || up === 6)) return "double";
      if ((hand.total === 15 || hand.total === 16) && up >= 4 && up <= 6) return "double";
      if (hand.total === 17 && up >= 3 && up <= 6) return "double";
    }
    return "hit";
  }
  if (hand.total <= 8) return "hit";
  if (hand.total === 9) return allow.double && up >= 3 && up <= 6 ? "double" : "hit";
  if (hand.total === 10) return allow.double && up >= 2 && up <= 9 ? "double" : "hit";
  if (hand.total === 11) return allow.double && up <= 10 ? "double" : "hit";
  if (hand.total === 12) return up >= 4 && up <= 6 ? "stand" : "hit";
  if (hand.total >= 13 && hand.total <= 16) return up >= 2 && up <= 6 ? "stand" : "hit";
  return "stand";
}

function freshHand(bet: number, cards: BjCard[]): BjHand {
  return { cards, bet, done: false, doubled: false, splitAces: false };
}

export function dealBlackjack(state: BjState, bet: number): BjState {
  if (state.phase !== "bet" && state.phase !== "done" && state.phase !== "over") return state;
  const next: BjState = structuredClone(state);
  next.dealer = [];
  next.hideHole = true;
  for (const seat of next.seats) {
    seat.hands = [];
    seat.insurance = 0;
    seat.focus = 0;
  }
  const wager = Math.max(10, Math.min(bet, next.seats[0].chips || bet));
  for (const seat of next.seats) {
    const stake = Math.min(seat.human ? wager : Math.min(wager, seat.chips || wager), seat.chips);
    if (stake <= 0) {
      seat.hands = [];
      continue;
    }
    seat.chips -= stake;
    seat.hands = [freshHand(stake, [draw(next), draw(next)])];
  }
  next.dealer = [draw(next), draw(next)];
  next.bet = wager;
  next.peak = Math.max(next.peak, next.seats[0].chips + (next.seats[0].hands[0]?.bet ?? 0));
  if (next.dealer[0].r === 14) {
    next.phase = "insurance";
    next.message = "인슈어런스에 가입할까요";
    return next;
  }
  if (isBlackjack(next.dealer)) {
    next.hideHole = false;
    next.message = "딜러 블랙잭";
    return settle(next);
  }
  return beginAct(next);
}

function beginAct(state: BjState): BjState {
  const human = state.seats[0];
  if (human.hands[0] && isBlackjack(human.hands[0].cards)) {
    human.hands[0].done = true;
  }
  const turn = state.seats.findIndex((seat) => seat.hands.some((hand) => !hand.done));
  if (turn < 0) return playDealer(state);
  state.phase = "act";
  state.turn = turn;
  state.message = state.seats[turn].human ? "히트, 스탠드, 더블, 스플릿" : `${state.seats[turn].name} 생각 중`;
  if (!state.seats[turn].human) return playAiSeat(state, turn);
  return state;
}

export function takeInsurance(state: BjState, yes: boolean): BjState {
  if (state.phase !== "insurance") return state;
  const next: BjState = structuredClone(state);
  const human = next.seats[0];
  if (yes && human.hands[0]) {
    const cost = Math.min(human.chips, Math.floor(human.hands[0].bet / 2));
    human.chips -= cost;
    human.insurance = cost;
  }
  if (isBlackjack(next.dealer)) {
    next.hideHole = false;
    next.message = "딜러 블랙잭";
    return settle(next);
  }
  return beginAct(next);
}

function currentHand(seat: BjSeat) {
  return seat.hands[seat.focus];
}

export function legalBj(state: BjState): BjAction[] {
  if (state.phase !== "act" || !state.seats[state.turn]?.human) return [];
  const seat = state.seats[0];
  const hand = currentHand(seat);
  if (!hand || hand.done) return [];
  const actions: BjAction[] = ["hit", "stand"];
  const first = hand.cards.length === 2 && !hand.doubled && !hand.splitAces;
  if (first && seat.chips >= hand.bet) actions.push("double");
  if (first && seat.chips >= hand.bet && Math.min(10, hand.cards[0].r) === Math.min(10, hand.cards[1].r) && seat.hands.length < 2) actions.push("split");
  if (hand.splitAces) return ["stand"];
  return actions;
}

function advanceHuman(state: BjState): BjState {
  const seat = state.seats[0];
  const open = seat.hands.findIndex((hand, index) => index > seat.focus && !hand.done);
  if (open >= 0) {
    seat.focus = open;
    state.message = "다음 핸드";
    return state;
  }
  const nextSeat = state.seats.findIndex((item, index) => index > 0 && item.hands.some((hand) => !hand.done));
  if (nextSeat >= 0) return playAiSeat(state, nextSeat);
  return playDealer(state);
}

export function actBlackjack(state: BjState, action: BjAction): BjState {
  if (!legalBj(state).includes(action)) return state;
  const next: BjState = structuredClone(state);
  const seat = next.seats[0];
  const hand = seat.hands[seat.focus];
  if (action === "stand") {
    hand.done = true;
    return advanceHuman(next);
  }
  if (action === "hit" || action === "double") {
    if (action === "double") {
      const extra = Math.min(seat.chips, hand.bet);
      seat.chips -= extra;
      hand.bet += extra;
      hand.doubled = true;
    }
    hand.cards.push(draw(next));
    if (totals(hand.cards).bust || action === "double" || hand.cards.length >= 2 && hand.splitAces) hand.done = true;
    if (totals(hand.cards).bust) next.message = "버스트";
    return hand.done ? advanceHuman(next) : next;
  }
  const [left, right] = hand.cards;
  seat.chips -= hand.bet;
  const aces = left.r === 14;
  seat.hands = [
    { cards: [left, draw(next)], bet: hand.bet, done: aces, doubled: false, splitAces: aces },
    { cards: [right, draw(next)], bet: hand.bet, done: aces, doubled: false, splitAces: aces },
  ];
  seat.focus = 0;
  next.message = aces ? "에이스 스플릿, 한 장씩" : "스플릿";
  return aces ? advanceHuman(next) : next;
}

function playAiSeat(state: BjState, seatId: number): BjState {
  const seat = state.seats[seatId];
  state.turn = seatId;
  for (let index = 0; index < seat.hands.length; index += 1) {
    const hand = seat.hands[index];
    while (!hand.done) {
      const action = basicAction(hand.cards, state.dealer[0], {
        double: hand.cards.length === 2 && !hand.splitAces && seat.chips >= hand.bet,
        split: hand.cards.length === 2 && seat.hands.length < 2 && seat.chips >= hand.bet && Math.min(10, hand.cards[0].r) === Math.min(10, hand.cards[1].r),
      });
      if (action === "stand" || hand.splitAces) {
        hand.done = true;
        break;
      }
      if (action === "double" && hand.cards.length === 2 && seat.chips >= hand.bet) {
        seat.chips -= hand.bet;
        hand.bet += hand.bet;
        hand.doubled = true;
        hand.cards.push(draw(state));
        hand.done = true;
        break;
      }
      if (action === "split" && hand.cards.length === 2 && seat.hands.length < 2 && seat.chips >= hand.bet) {
        const [left, right] = hand.cards;
        seat.chips -= hand.bet;
        const aces = left.r === 14;
        const first = { cards: [left, draw(state)], bet: hand.bet, done: aces, doubled: false, splitAces: aces };
        const second = { cards: [right, draw(state)], bet: hand.bet, done: aces, doubled: false, splitAces: aces };
        seat.hands.splice(index, 1, first, second);
        if (aces) break;
        continue;
      }
      hand.cards.push(draw(state));
      if (totals(hand.cards).bust || totals(hand.cards).total >= 21) hand.done = true;
    }
  }
  const later = state.seats.findIndex((item, index) => index > seatId && item.hands.some((hand) => !hand.done));
  if (later >= 0) return playAiSeat(state, later);
  return playDealer(state);
}

function playDealer(state: BjState): BjState {
  state.hideHole = false;
  state.phase = "dealer";
  const someone = state.seats.some((seat) => seat.hands.some((hand) => !totals(hand.cards).bust && !isBlackjack(hand.cards)));
  if (someone) {
    while (dealerHits(state.dealer)) state.dealer.push(draw(state));
  }
  return settle(state);
}

function settle(state: BjState): BjState {
  const dealerBj = isBlackjack(state.dealer);
  const dealer = totals(state.dealer);
  for (const seat of state.seats) {
    if (seat.insurance) {
      seat.chips += seat.insurance + insurancePayout(seat.insurance, dealerBj);
      seat.insurance = 0;
    }
    for (const hand of seat.hands) {
      const playerBj = isBlackjack(hand.cards) && !hand.splitAces && seat.hands.length === 1;
      let outcome: "blackjack" | "win" | "push" | "lose" = "lose";
      if (totals(hand.cards).bust) outcome = "lose";
      else if (playerBj && dealerBj) outcome = "push";
      else if (playerBj) outcome = "blackjack";
      else if (dealerBj || dealer.bust === false && dealer.total > totals(hand.cards).total) outcome = "lose";
      else if (dealer.bust || totals(hand.cards).total > dealer.total) outcome = "win";
      else outcome = "push";
      const profit = handPayout(outcome, hand.bet);
      seat.chips += hand.bet + profit;
    }
  }
  state.phase = "done";
  const mine = state.seats[0];
  state.peak = Math.max(state.peak, mine.chips);
  const dealerText = dealer.bust ? "딜러 버스트" : `딜러 ${dealer.total}`;
  state.message = `${dealerText} · 나 ${mine.chips}칩`;
  if (state.seats.every((seat) => seat.chips <= 0)) {
    state.phase = "over";
    state.message = "칩이 떨어졌어요";
  }
  return state;
}

export function playBasic(cards: BjCard[], dealerUp: BjCard) {
  return basicAction(cards, dealerUp, { double: cards.length === 2, split: cards.length === 2 && Math.min(10, cards[0].r) === Math.min(10, cards[1].r) });
}

export type { Suit };
