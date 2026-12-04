/** Scoundrel solitaire. 44 cards: no red aces, no red face cards. */

import type { Card, Suit } from "@/lib/poker/engine";
import { shuffleWithSeed } from "@/lib/rng";

export type RunState = {
  hp: number;
  maxHp: number;
  deck: Card[];
  room: Card[];
  weapon: Card | null;
  lastKill: number | null;
  bare: boolean;
  canAvoid: boolean;
  potionUsed: boolean;
  played: number;
  slain: number;
  phase: "play" | "dead" | "clear";
  message: string;
};

export function cardValue(card: Card) {
  return card.r;
}

export function isMonster(card: Card) {
  return card.s === 0 || card.s === 3;
}

export function isWeapon(card: Card) {
  return card.s === 2;
}

export function isPotion(card: Card) {
  return card.s === 1;
}

export function makeScoundrelDeck(seed: number) {
  const cards: Card[] = [];
  for (const suit of [0, 1, 2, 3] as Suit[]) {
    for (let rank = 2; rank <= 14; rank += 1) {
      const red = suit === 1 || suit === 2;
      if (red && (rank === 14 || rank >= 11)) continue;
      cards.push({ r: rank, s: suit });
    }
  }
  return shuffleWithSeed(cards, seed >>> 0);
}

function refill(state: RunState) {
  while (state.room.length < 4 && state.deck.length) state.room.push(state.deck.pop() as Card);
}

export function createRun(seed: number): RunState {
  const deck = makeScoundrelDeck(seed);
  const state: RunState = {
    hp: 20,
    maxHp: 20,
    deck: deck.items,
    room: [],
    weapon: null,
    lastKill: null,
    bare: false,
    canAvoid: true,
    potionUsed: false,
    played: 0,
    slain: 0,
    phase: "play",
    message: "방 4장 중 3장을 처리하세요",
  };
  refill(state);
  return state;
}

export function weaponAllows(state: RunState, monster: number) {
  if (!state.weapon || state.bare) return false;
  if (state.lastKill == null) return true;
  return monster < state.lastKill;
}

function finishIfNeeded(state: RunState) {
  if (state.hp <= 0) {
    state.hp = 0;
    state.phase = "dead";
    state.message = "쓰러졌어요";
    return;
  }
  if (!state.deck.length && !state.room.length) {
    state.phase = "clear";
    state.message = "던전을 비웠어요";
    return;
  }
  const carry = state.deck.length > 0 && state.room.length === 1 && state.played >= 3;
  if (carry) {
    state.played = 0;
    state.potionUsed = false;
    state.canAvoid = true;
    state.bare = false;
    refill(state);
    state.message = "다음 방";
  } else if (!state.deck.length) {
    state.message = "남은 패를 모두 처리하세요";
  }
}

export function avoidRoom(state: RunState): RunState {
  if (state.phase !== "play" || !state.canAvoid || state.played > 0 || state.room.length < 2) return state;
  const next = structuredClone(state);
  next.deck.unshift(...next.room);
  next.room = [];
  next.canAvoid = false;
  next.played = 0;
  next.potionUsed = false;
  refill(next);
  next.message = "방을 피했습니다. 다음은 피할수 없어요";
  return next;
}

export function playCard(state: RunState, index: number, mode: "auto" | "weapon" | "bare" = "auto"): RunState {
  if (state.phase !== "play") return state;
  const card = state.room[index];
  if (!card) return state;
  const next = structuredClone(state);
  const chosen = next.room[index];
  next.room.splice(index, 1);
  if (isWeapon(chosen)) {
    next.weapon = chosen;
    next.lastKill = null;
    next.message = `무기 ${chosen.r}`;
  } else if (isPotion(chosen)) {
    if (!next.potionUsed) {
      next.hp = Math.min(next.maxHp, next.hp + chosen.r);
      next.potionUsed = true;
      next.message = `물약 +${chosen.r}`;
    } else next.message = "이 방의 물약은 이미 마셨습니다";
  } else {
    if (mode === "weapon" && !weaponAllows(next, chosen.r)) return state;
    const useWeapon = mode === "bare" ? false : weaponAllows(next, chosen.r);
    if (useWeapon && next.weapon) {
      const damage = Math.max(0, chosen.r - next.weapon.r);
      next.hp -= damage;
      next.lastKill = chosen.r;
      next.slain += 1;
      next.message = damage ? `무기 피해 ${damage}` : "무기가 막았습니다";
    } else {
      next.hp -= chosen.r;
      next.slain += 1;
      next.message = `맨손 피해 ${chosen.r}`;
    }
  }
  next.played += 1;
  finishIfNeeded(next);
  return next;
}

export function scoreRun(state: RunState) {
  if (state.phase === "clear") return 100 + state.hp;
  if (state.phase === "dead") return state.slain;
  return 0;
}
