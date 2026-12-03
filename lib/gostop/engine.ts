/** Two-player matgo and three-player go-stop. */

import { shuffleWithSeed } from "@/lib/rng";
import { HWATU, hwatu, monthOf } from "./cards";
import { cardsOf, payment, scoreCaptures } from "./score";

export type GsEvent = "jjok" | "ttadak" | "ppuk" | "sweep" | "clear" | "ppuk-take";

export type GsPlayer = {
  id: number;
  name: string;
  human: boolean;
  hand: number[];
  captured: number[];
  bonusPi: number;
  bonusPoints: number;
  gos: number;
  shakes: number;
  shaken: number[];
  scoreAtGo: number;
  won: number;
};

export type GsState = {
  v: 1;
  players: number;
  seats: GsPlayer[];
  field: number[];
  deck: number[];
  turn: number;
  phase: "play" | "choose" | "decide" | "over";
  ppukMonths: number[];
  choice: number[];
  pendingHand: number | null;
  message: string;
  log: string[];
  seed: number;
  peak: number;
};

const NAMES = ["맞은편", "옆자리"];

export function resolveCapture(field: number[], played: number, draw: number | null, choice: number | null) {
  let next = field.slice();
  const captured: number[] = [];
  const events: GsEvent[] = [];
  const month = monthOf(played);
  const matches = next.filter((id) => monthOf(id) === month);
  let parked: number[] | null = null;
  if (matches.length >= 3) {
    next = next.filter((id) => monthOf(id) !== month);
    captured.push(...matches, played);
    events.push("sweep");
  } else if (matches.length === 2) {
    const chosen = matches.find((id) => id === choice) ?? matches[0];
    next = next.filter((id) => id !== chosen);
    captured.push(chosen, played);
  } else if (matches.length === 1) {
    next = next.filter((id) => id !== matches[0]);
    parked = [matches[0], played];
  } else {
    next = [...next, played];
  }
  const playedOnTwo = matches.length === 2;
  if (draw == null) {
    if (parked) captured.push(...parked);
  } else if (parked && monthOf(draw) === month) {
    next = [...next, ...parked, draw];
    events.push("ppuk");
  } else {
    if (parked) captured.push(...parked);
    const drawMatches = next.filter((id) => monthOf(id) === monthOf(draw));
    if (drawMatches.length >= 3) {
      next = next.filter((id) => monthOf(id) !== monthOf(draw));
      captured.push(...drawMatches, draw);
      events.push("sweep");
    } else if (drawMatches.length > 0 && playedOnTwo && monthOf(draw) === month) {
      next = next.filter((id) => monthOf(id) !== month);
      captured.push(...drawMatches, draw);
      events.push("ttadak");
    } else if (drawMatches.length === 1 && drawMatches[0] === played && matches.length === 0) {
      next = next.filter((id) => id !== played);
      captured.push(played, draw);
      events.push("jjok");
    } else if (drawMatches.length >= 1) {
      next = next.filter((id) => monthOf(id) !== monthOf(draw));
      captured.push(...drawMatches, draw);
      if (drawMatches.length >= 3) events.push("sweep");
    } else next = [...next, draw];
  }
  if (field.length > 0 && next.length === 0) events.push("clear");
  return { field: next, captured, events };
}

function emptySeat(id: number, name: string, human: boolean): GsPlayer {
  return {
    id, name, human, hand: [], captured: [], bonusPi: 0, bonusPoints: 0, gos: 0, shakes: 0, shaken: [], scoreAtGo: 0, won: 0,
  };
}

function handSize(players: number) {
  return players === 2 ? 10 : 7;
}

function fieldSize(players: number) {
  return players === 2 ? 8 : 6;
}

export function scoreSeat(seat: GsPlayer) {
  return scoreCaptures(cardsOf(seat.captured), seat.bonusPi, seat.bonusPoints);
}

function bonusFor(events: GsEvent[]) {
  return events.filter((event) => event === "jjok" || event === "ttadak" || event === "clear" || event === "ppuk-take").length;
}

export function createGo(players: 2 | 3, seed: number): GsState {
  const count = players === 3 ? 3 : 2;
  let cursor = seed >>> 0;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const dealt = shuffleWithSeed(HWATU.map((card) => card.id), cursor ^ (attempt * 97));
    cursor = dealt.seed;
    const deck = dealt.items.slice();
    const seats = Array.from({ length: count }, (_, id) => emptySeat(id, id === 0 ? "나" : NAMES[id - 1], id === 0));
    for (let i = 0; i < handSize(count); i += 1) {
      for (const seat of seats) seat.hand.push(deck.pop() ?? 0);
    }
    const field: number[] = [];
    for (let i = 0; i < fieldSize(count); i += 1) field.push(deck.pop() ?? 0);
    const crowded = seats.some((seat) => hasFour(seat.hand)) || hasFour(field);
    if (!crowded) {
      return {
        v: 1,
        players: count,
        seats,
        field,
        deck,
        turn: 0,
        phase: "play",
        ppukMonths: [],
        choice: [],
        pendingHand: null,
        message: count === 2 ? "맞고. 낼 패를 고르세요" : "고스톱. 낼 패를 고르세요",
        log: [],
        seed: cursor,
        peak: 0,
      };
    }
  }
  return createGo(players, cursor + 1);
}

function hasFour(ids: number[]) {
  const counts = new Map<number, number>();
  for (const id of ids) counts.set(monthOf(id), (counts.get(monthOf(id)) ?? 0) + 1);
  return [...counts.values()].some((count) => count >= 4);
}

function monthCount(ids: number[], month: number) {
  return ids.filter((id) => monthOf(id) === month).length;
}

export function shakeMonths(seat: GsPlayer) {
  const months = new Set<number>();
  for (const id of seat.hand) {
    const month = monthOf(id);
    if (!seat.shaken.includes(month) && monthCount(seat.hand, month) >= 3) months.add(month);
  }
  return [...months];
}

export function bombMonths(seat: GsPlayer, field: number[]) {
  const months: number[] = [];
  for (let month = 1; month <= 12; month += 1) {
    if (monthCount(seat.hand, month) >= 3 && monthCount(field, month) === 1) months.push(month);
  }
  return months;
}

function pushLog(state: GsState, line: string) {
  state.log = [line, ...state.log].slice(0, 6);
  state.message = line;
}

function afterTurn(state: GsState, seat: GsPlayer): GsState {
  const score = scoreSeat(seat);
  if (score.total > seat.scoreAtGo && score.total >= 1) {
    if (!seat.human) {
      const deckLeft = state.deck.length;
      const threat = state.seats.some((other) => other.id !== seat.id && scoreSeat(other).bright >= 2);
      const go = score.total < 7 && deckLeft > 6 && seat.gos < 2 && !threat;
      state.phase = "decide";
      return decideGo(state, go);
    }
    state.phase = "decide";
    state.message = `${score.total}점. 고 또는 스톱`;
    return state;
  }
  return passTurn(state);
}

function passTurn(state: GsState) {
  if (state.seats.every((seat) => seat.hand.length === 0)) return finishByScore(state);
  let guard = 0;
  do {
    state.turn = (state.turn + 1) % state.seats.length;
    guard += 1;
  } while (state.seats[state.turn].hand.length === 0 && guard <= state.seats.length);
  if (state.seats[state.turn].hand.length === 0) return finishByScore(state);
  state.phase = "play";
  if (!state.seats[state.turn].human) return aiPlay(state);
  state.message = "낼 패를 고르세요";
  return state;
}

function finishByScore(state: GsState) {
  const scores = state.seats.map((seat) => scoreSeat(seat).total);
  const best = Math.max(...scores);
  if (best <= 0) {
    state.phase = "over";
    state.message = "점수를 낸 사람이 없습니다";
    return state;
  }
  const winner = scores.indexOf(best);
  return pay(state, winner);
}

function pay(state: GsState, winnerId: number) {
  const winner = state.seats[winnerId];
  const mine = scoreSeat(winner);
  let gained = 0;
  for (const loser of state.seats) {
    if (loser.id === winnerId) continue;
    const theirs = scoreSeat(loser);
    const result = payment({
      base: mine.total,
      winnerGos: winner.gos,
      winnerShakes: winner.shakes,
      winnerPiPoints: mine.pi,
      winnerBrightPoints: mine.bright,
      winnerAnimalPoints: mine.animal,
      loserPi: theirs.piCount,
      loserBrights: theirs.brightCount,
      loserAnimals: theirs.animalCount,
      loserGos: loser.gos,
    });
    loser.won -= result.total;
    gained += result.total;
  }
  winner.won += gained;
  state.peak = Math.max(state.peak, state.seats[0].won);
  state.phase = "over";
  state.message = `${winner.name} ${mine.total}점, 정산 ${gained}`;
  return state;
}

export function decideGo(state: GsState, go: boolean): GsState {
  if (state.phase !== "decide") return state;
  const next = structuredClone(state);
  const seat = next.seats[next.turn];
  if (go) {
    seat.gos += 1;
    seat.scoreAtGo = scoreSeat(seat).total;
    pushLog(next, `${seat.name} ${seat.gos}고`);
    return passTurn(next);
  }
  return pay(next, seat.id);
}

function give(seat: GsPlayer, ids: number[], events: GsEvent[]) {
  seat.captured.push(...ids);
  seat.bonusPi += bonusFor(events);
}

export function shakeGo(state: GsState, month: number): GsState {
  if (state.phase !== "play" || !state.seats[state.turn].human) return state;
  const next = structuredClone(state);
  const seat = next.seats[next.turn];
  if (!shakeMonths(seat).includes(month)) return state;
  seat.shaken.push(month);
  seat.shakes += 1;
  pushLog(next, `${month}월 흔들기`);
  return next;
}

export function bombGo(state: GsState, month: number): GsState {
  if (state.phase !== "play") return state;
  const seat = state.seats[state.turn];
  if (!bombMonths(seat, state.field).includes(month)) return state;
  const next = structuredClone(state);
  const player = next.seats[next.turn];
  const handIds = player.hand.filter((id) => monthOf(id) === month);
  const fieldId = next.field.find((id) => monthOf(id) === month);
  player.hand = player.hand.filter((id) => monthOf(id) !== month);
  next.field = next.field.filter((id) => id !== fieldId);
  player.captured.push(...handIds, fieldId ?? -1);
  player.bonusPoints += 2;
  player.shakes += 1;
  player.shaken.push(month);
  const draw = next.deck.pop();
  if (draw != null) {
    const resolved = resolveCapture(next.field, draw, null, null);
    next.field = resolved.field;
    give(player, resolved.captured, resolved.events);
  }
  pushLog(next, `${month}월 폭탄`);
  return afterTurn(next, player);
}

export function playGo(state: GsState, handIndex: number, choice: number | null = null): GsState {
  if (state.phase !== "play" && state.phase !== "choose") return state;
  const seat = state.seats[state.turn];
  const index = state.phase === "choose" ? state.pendingHand ?? handIndex : handIndex;
  const played = seat.hand[index];
  if (played == null) return state;
  const matches = state.field.filter((id) => monthOf(id) === monthOf(played));
  if (matches.length === 2 && choice == null) {
    const next = structuredClone(state);
    next.phase = "choose";
    next.pendingHand = index;
    next.choice = matches;
    next.message = "어느 쪽을 먹을까요";
    return next;
  }
  const next = structuredClone(state);
  const player = next.seats[next.turn];
  player.hand.splice(index, 1);
  const draw = next.deck.pop() ?? null;
  const resolved = resolveCapture(next.field, played, draw, choice);
  next.field = resolved.field;
  give(player, resolved.captured, resolved.events);
  const capturedMonths = new Set(resolved.captured.map(monthOf));
  for (const month of capturedMonths) {
    if (next.ppukMonths.includes(month)) {
      player.bonusPi += 1;
      next.ppukMonths = next.ppukMonths.filter((item) => item !== month);
    }
  }
  if (resolved.events.includes("ppuk")) next.ppukMonths.push(monthOf(played));
  next.choice = [];
  next.pendingHand = null;
  const label = resolved.events.includes("ppuk") ? "뻑" :
    resolved.events.includes("ttadak") ? "따닥" :
    resolved.events.includes("jjok") ? "쪽" :
    resolved.events.includes("sweep") ? "싹쓸이" : "먹었습니다";
  pushLog(next, `${hwatu(played).month}월 ${label}`);
  return afterTurn(next, player);
}

function aiPlay(state: GsState): GsState {
  const seat = state.seats[state.turn];
  for (const month of shakeMonths(seat)) {
    seat.shaken.push(month);
    seat.shakes += 1;
  }
  const bomb = bombMonths(seat, state.field)[0];
  if (bomb) return bombGo(state, bomb);
  let bestIndex = 0;
  let bestScore = -100;
  let bestChoice: number | null = null;
  seat.hand.forEach((id, index) => {
    const matches = state.field.filter((card) => monthOf(card) === monthOf(id));
    const choices = matches.length === 2 ? matches : [null];
    for (const choice of choices) {
      const score = rankPlay(id, state.field, choice);
      if (score > bestScore) {
        bestScore = score;
        bestIndex = index;
        bestChoice = choice;
      }
    }
  });
  const played = playGo(state, bestIndex, bestChoice);
  if (played.phase === "decide") {
    const actor = played.seats[played.turn];
    const go = scoreSeat(actor).total < 7 && played.deck.length > 6 && actor.gos < 2;
    return decideGo(played, go);
  }
  return played;
}

function rankPlay(id: number, field: number[], choice: number | null) {
  const matches = field.filter((card) => monthOf(card) === monthOf(id));
  const card = hwatu(id);
  if (matches.length >= 3) return 8;
  if (matches.length === 1) {
    const target = hwatu(matches[0]);
    return 3 + (target.kind === "bright" ? 4 : target.kind === "animal" ? 2 : target.kind === "ribbon" ? 2 : 0);
  }
  if (matches.length === 2) {
    const target = hwatu(choice ?? matches[0]);
    return 2 + (target.kind === "bright" ? 3 : 1);
  }
  return card.kind === "bright" ? -2 : card.kind === "junk" || card.kind === "double" ? 1 : 0;
}

export function continueGo(state: GsState, seed: number): GsState {
  const next = createGo((state.players === 3 ? 3 : 2), seed);
  next.seats.forEach((seat, index) => {
    seat.won = state.seats[index]?.won ?? 0;
  });
  next.peak = Math.max(state.peak, state.seats[0]?.won ?? 0);
  return next;
}

export function humanGo(state: GsState, handIndex: number, choice: number | null = null) {
  if (!state.seats[state.turn].human) return state;
  return playGo(state, handIndex, choice);
}
