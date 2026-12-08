/** Standard two-player Matgo and three-player Go-Stop engine with 2-step (hand -> deck flip) turns. */

import { shuffleWithSeed } from "@/lib/rng";
import { HWATU, hwatu, hwatuLabel, monthOf } from "./cards";
import { cardsOf, nagariMultiplier, payment, scoreCaptures, winThreshold } from "./score";

export type GsEvent = "jjok" | "ttadak" | "ppuk" | "sweep" | "clear" | "ppuk-take" | "bomb";

export type GsPhase = "play" | "choose-hand" | "flip" | "choose-draw" | "resolve" | "decide" | "over";

export type GsTurn = {
  actorId: number;
  playedCard: number | null;
  bombMonth: number | null;
  playedOnTwo: boolean;
  playedMissed: boolean;
  parked: number[];
  captured: number[];
  events: GsEvent[];
  flippedCard: number | null;
  stolenPi: number;
};

export type GsPlayer = {
  id: number;
  name: string;
  human: boolean;
  hand: number[];
  captured: number[];
  bonusPi: number;
  bonusPoints: number;
  freeFlips: number;
  ppukCount: number;
  gos: number;
  shakes: number;
  shaken: number[];
  scoreAtGo: number;
  won: number;
};

export type GsSeatSettlement = {
  seatId: number;
  name: string;
  delta: number;
  score: number;
  baks: string[];
};

export type GsSettlement = {
  kind: "win" | "loss" | "nagari";
  winnerId: number | null;
  winnerName: string | null;
  reason: string;
  baseScore: number;
  scoreBreakdown: string[];
  multipliers: string[];
  myDelta: number;
  rows: GsSeatSettlement[];
  finalAction: string | null;
};

export type GsState = {
  v: 2;
  players: number;
  seats: GsPlayer[];
  field: number[];
  deck: number[];
  turn: number;
  phase: GsPhase;
  ppukMonths: number[];
  choice: number[];
  pendingHand: number | null;
  turnAction: GsTurn | null;
  lastPlayed: number | null;
  lastFlip: number | null;
  nagari: number;
  endedByNagari: boolean;
  winnerId: number | null;
  settlement?: GsSettlement | null;
  message: string;
  log: string[];
  seed: number;
  peak: number;
};

const NAMES = ["맞은편", "옆자리"];

function cardValue(id: number) {
  const card = hwatu(id);
  if (card.kind === "bright") return 60;
  if (card.kind === "double") return 50;
  if (card.animal === "sake") return 46;
  if (card.animal === "warbler" || card.animal === "cuckoo" || card.animal === "geese") return 42;
  if (card.kind === "ribbon") return 32;
  if (card.kind === "animal") return 26;
  return 12;
}

function pickBestCard(ids: number[]) {
  return ids.slice().sort((a, b) => cardValue(b) - cardValue(a))[0] ?? ids[0];
}

/** Pure single-turn capture resolver (also used by unit tests). */
export function resolveCapture(
  field: number[],
  played: number,
  draw: number | null,
  choice: number | null,
  drawChoice: number | null = null,
) {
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
    } else if (drawMatches.length === 2) {
      const chosen = drawMatches.find((id) => id === drawChoice) ?? pickBestCard(drawMatches);
      next = next.filter((id) => id !== chosen);
      captured.push(chosen, draw);
    } else if (drawMatches.length === 1) {
      next = next.filter((id) => id !== drawMatches[0]);
      captured.push(drawMatches[0], draw);
    } else {
      next = [...next, draw];
    }
  }
  if (field.length > 0 && next.length === 0) events.push("clear");
  return { field: next, captured, events };
}

function emptySeat(id: number, name: string, human: boolean): GsPlayer {
  return {
    id,
    name,
    human,
    hand: [],
    captured: [],
    bonusPi: 0,
    bonusPoints: 0,
    freeFlips: 0,
    ppukCount: 0,
    gos: 0,
    shakes: 0,
    shaken: [],
    scoreAtGo: 0,
    won: 0,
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

function hasTurnsLeft(seat: GsPlayer) {
  return seat.hand.length > 0 || seat.freeFlips > 0;
}

function pushLog(state: GsState, line: string) {
  state.log = [line, ...state.log].slice(0, 6);
  state.message = line;
}

export function createGo(players: 2 | 3, seed: number): GsState {
  const count = players === 3 ? 3 : 2;
  let cursor = seed >>> 0;
  for (let attempt = 0; attempt < 24; attempt += 1) {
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
      const target = winThreshold(count);
      return {
        v: 2,
        players: count,
        seats,
        field,
        deck,
        turn: 0,
        phase: "play",
        ppukMonths: [],
        choice: [],
        pendingHand: null,
        turnAction: null,
        lastPlayed: null,
        lastFlip: null,
        nagari: 0,
        endedByNagari: false,
        winnerId: null,
        message: count === 2 ? `맞고 (${target}점부터 고/스톱). 낼 패를 고르세요` : `고스톱 (${target}점부터 고/스톱). 낼 패를 고르세요`,
        log: [],
        seed: cursor,
        peak: 0,
      };
    }
  }
  return createGo(players, cursor + 1);
}

/** Steal actual pi cards (preferring 1-pi junk, falling back to 2-pi double) from every opponent. */
function stealPiFromOpponents(state: GsState, winnerId: number, countPerOpponent: number) {
  if (countPerOpponent <= 0) return 0;
  const winner = state.seats[winnerId];
  let stolenTotal = 0;
  for (const other of state.seats) {
    if (other.id === winnerId) continue;
    for (let n = 0; n < countPerOpponent; n += 1) {
      let idx = other.captured.findIndex((id) => hwatu(id).kind === "junk");
      if (idx < 0) idx = other.captured.findIndex((id) => hwatu(id).kind === "double");
      if (idx < 0) break;
      const [cardId] = other.captured.splice(idx, 1);
      winner.captured.push(cardId);
      stolenTotal += 1;
    }
  }
  return stolenTotal;
}

function stealCountFor(events: GsEvent[]) {
  return events.filter(
    (event) => event === "jjok" || event === "ttadak" || event === "clear" || event === "ppuk-take" || event === "bomb",
  ).length;
}

function eventTag(events: GsEvent[]) {
  const labels: string[] = [];
  if (events.includes("bomb")) labels.push("폭탄");
  if (events.includes("ppuk")) labels.push("뻑");
  if (events.includes("ttadak")) labels.push("따닥");
  if (events.includes("jjok")) labels.push("쪽");
  if (events.includes("ppuk-take")) labels.push("뻑 먹기");
  else if (events.includes("sweep")) labels.push("싹");
  if (events.includes("clear")) labels.push("판쓸이");
  return labels.join("·");
}

function pay(state: GsState, winnerId: number, overrideBase?: number, reason = "스톱") {
  const winner = state.seats[winnerId];
  const mine = scoreSeat(winner);
  const base = overrideBase ?? mine.total;
  const finalAction = state.log[0] ?? null;
  const rows: GsSeatSettlement[] = [];
  let gained = 0;
  let myDelta = 0;

  for (const loser of state.seats) {
    if (loser.id === winnerId) continue;
    const theirs = scoreSeat(loser);
    const result = payment({
      base,
      winnerGos: overrideBase ? 0 : winner.gos,
      winnerShakes: overrideBase ? 0 : winner.shakes,
      winnerPiPoints: overrideBase ? 0 : mine.pi,
      winnerBrightPoints: overrideBase ? 0 : mine.bright,
      winnerAnimals: overrideBase ? 0 : mine.animalCount,
      loserPi: theirs.piCount,
      loserBrights: theirs.brightCount,
      loserGos: overrideBase ? 0 : loser.gos,
      players: state.players,
      nagari: state.nagari,
    });
    const baks = [
      result.piBak ? "피박" : "",
      result.brightBak ? "광박" : "",
      result.animalBak ? "멍따" : "",
      result.goBak > 1 ? "고박" : "",
    ].filter(Boolean);
    loser.won -= result.total;
    gained += result.total;
    if (loser.id === 0) myDelta = -result.total;
    rows.push({
      seatId: loser.id,
      name: loser.name,
      delta: -result.total,
      score: theirs.total,
      baks,
    });
  }

  winner.won += gained;
  if (winnerId === 0) myDelta = gained;
  rows.unshift({
    seatId: winner.id,
    name: winner.name,
    delta: gained,
    score: base,
    baks: [],
  });

  const scoreBreakdown: string[] = [];
  if (overrideBase != null) {
    scoreBreakdown.push(`${reason} ${base}점`);
  } else {
    if (mine.bright > 0) scoreBreakdown.push(`광 ${mine.bright}점`);
    if (mine.animal > 0) scoreBreakdown.push(`${mine.godori ? "고도리·" : ""}열끗 ${mine.animal}점`);
    if (mine.ribbon > 0) {
      const dans = [mine.hong ? "홍단" : "", mine.cheong ? "청단" : "", mine.cho ? "초단" : ""].filter(Boolean);
      scoreBreakdown.push(`${dans.length ? `${dans.join("·")}·` : ""}띠 ${mine.ribbon}점`);
    }
    if (mine.pi > 0) scoreBreakdown.push(`피 ${mine.pi}점 (${mine.piCount}장)`);
  }

  const multipliers: string[] = [];
  if (!overrideBase) {
    if (winner.gos >= 3) multipliers.push(`${winner.gos}고 (+${winner.gos} · ×${2 ** (winner.gos - 2)})`);
    else if (winner.gos > 0) multipliers.push(`${winner.gos}고 (+${winner.gos})`);
    if (winner.shakes > 0) multipliers.push(`흔들·폭탄 ×${2 ** winner.shakes}`);
  }
  if (state.nagari > 0) multipliers.push(`나가리 ×${nagariMultiplier(state.nagari)}`);

  state.peak = Math.max(state.peak, state.seats[0].won);
  state.phase = "over";
  state.turnAction = null;
  state.endedByNagari = false;
  state.winnerId = winnerId;
  state.settlement = {
    kind: winnerId === 0 ? "win" : "loss",
    winnerId,
    winnerName: winner.name,
    reason,
    baseScore: base,
    scoreBreakdown,
    multipliers,
    myDelta,
    rows,
    finalAction,
  };
  if (winnerId === 0) {
    pushLog(state, `승리! ${reason} · ${base}점 (내 정산 +${gained})`);
  } else {
    pushLog(state, `패배 · ${winner.name} ${reason} (${base}점, 내 정산 ${myDelta})`);
  }
  return state;
}

function finishNagari(state: GsState) {
  const finalAction = state.log[0] ?? null;
  state.nagari += 1;
  state.endedByNagari = true;
  state.winnerId = null;
  state.turnAction = null;
  state.phase = "over";
  state.settlement = {
    kind: "nagari",
    winnerId: null,
    winnerName: null,
    reason: "나가리",
    baseScore: 0,
    scoreBreakdown: [],
    multipliers: [`다음 판 ×${nagariMultiplier(state.nagari)}`],
    myDelta: 0,
    rows: state.seats.map((seat) => ({
      seatId: seat.id,
      name: seat.name,
      delta: 0,
      score: scoreSeat(seat).total,
      baks: [],
    })),
    finalAction,
  };
  pushLog(state, `나가리! 아무도 나지 못함 (다음 판 ×${nagariMultiplier(state.nagari)})`);
  return state;
}

export function shakeGo(state: GsState, month: number): GsState {
  if (state.phase !== "play" || !state.seats[state.turn].human) return state;
  const next = structuredClone(state);
  const seat = next.seats[next.turn];
  if (!shakeMonths(seat).includes(month)) return state;
  seat.shaken.push(month);
  seat.shakes += 1;
  pushLog(next, `${seat.name}: ${month}월 흔들기 (×${2 ** seat.shakes})`);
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
  if (!player.shaken.includes(month)) {
    player.shaken.push(month);
    player.shakes += 1;
  }
  player.freeFlips += 2;
  const captured = fieldId != null ? [...handIds, fieldId] : [...handIds];
  next.lastPlayed = handIds[0] ?? null;
  next.lastFlip = null;
  next.turnAction = {
    actorId: player.id,
    playedCard: null,
    bombMonth: month,
    playedOnTwo: false,
    playedMissed: false,
    parked: [],
    captured,
    events: ["bomb"],
    flippedCard: null,
    stolenPi: 0,
  };
  next.phase = "flip";
  next.message = `${player.name}: ${month}월 폭탄! (빈 턴 +2) → 덱 뒤집기`;
  return next;
}

export function freeFlipGo(state: GsState): GsState {
  if (state.phase !== "play") return state;
  const seat = state.seats[state.turn];
  if (seat.freeFlips <= 0) return state;
  const next = structuredClone(state);
  const player = next.seats[next.turn];
  player.freeFlips -= 1;
  next.lastPlayed = null;
  next.lastFlip = null;
  next.turnAction = {
    actorId: player.id,
    playedCard: null,
    bombMonth: null,
    playedOnTwo: false,
    playedMissed: false,
    parked: [],
    captured: [],
    events: [],
    flippedCard: null,
    stolenPi: 0,
  };
  next.phase = "flip";
  return flipDeck(next);
}

/** Stage 1: play a card from hand onto the floor, then wait in phase "flip" for the deck flip. */
export function playHand(state: GsState, handIndex: number, choice: number | null = null): GsState {
  if (state.phase !== "play" && state.phase !== "choose-hand") return state;
  const seat = state.seats[state.turn];
  const index = state.phase === "choose-hand" ? (state.pendingHand ?? handIndex) : handIndex;
  const played = seat.hand[index];
  if (played == null) return state;

  const month = monthOf(played);
  const matches = state.field.filter((id) => monthOf(id) === month);
  if (matches.length === 2 && choice == null) {
    const next = structuredClone(state);
    next.phase = "choose-hand";
    next.pendingHand = index;
    next.choice = matches;
    next.message = `${hwatuLabel(played)} · 먹을 바닥 패를 고르세요`;
    return next;
  }

  const next = structuredClone(state);
  const player = next.seats[next.turn];
  player.hand.splice(index, 1);

  const captured: number[] = [];
  const events: GsEvent[] = [];
  let parked: number[] = [];
  let playedOnTwo = false;
  let playedMissed = false;

  if (matches.length >= 3) {
    next.field = next.field.filter((id) => monthOf(id) !== month);
    captured.push(...matches, played);
    events.push("sweep");
    if (next.ppukMonths.includes(month)) {
      next.ppukMonths = next.ppukMonths.filter((m) => m !== month);
      events.push("ppuk-take");
    }
  } else if (matches.length === 2) {
    const chosen = matches.find((id) => id === choice) ?? pickBestCard(matches);
    next.field = next.field.filter((id) => id !== chosen);
    captured.push(chosen, played);
    playedOnTwo = true;
  } else if (matches.length === 1) {
    next.field = next.field.filter((id) => id !== matches[0]);
    parked = [matches[0], played];
  } else {
    next.field = [...next.field, played];
    playedMissed = true;
  }

  next.choice = [];
  next.pendingHand = null;
  next.lastPlayed = played;
  next.lastFlip = null;
  next.turnAction = {
    actorId: player.id,
    playedCard: played,
    bombMonth: null,
    playedOnTwo,
    playedMissed,
    parked,
    captured,
    events,
    flippedCard: null,
    stolenPi: 0,
  };
  next.phase = "flip";
  next.message = `${player.name}: ${hwatuLabel(played)} 냄 → 덱 뒤집기`;
  return next;
}

/** Stage 2: flip the top card from the central deck onto the floor and resolve captures/events. */
export function flipDeck(state: GsState, drawChoice: number | null = null): GsState {
  if ((state.phase !== "flip" && state.phase !== "choose-draw") || !state.turnAction) return state;
  const next = structuredClone(state);
  const action = next.turnAction!;
  const player = next.seats[action.actorId];
  const hadFieldBeforeFlip = next.field.length > 0 || action.parked.length > 0;

  let draw = action.flippedCard;
  if (state.phase === "flip") {
    draw = next.deck.pop() ?? null;
    action.flippedCard = draw;
    next.lastFlip = draw;
  }

  const played = action.playedCard;
  const playedMonth = played != null ? monthOf(played) : null;
  const isFinalTurn = next.deck.length === 0 && next.seats.every((seat) => !hasTurnsLeft(seat));

  if (draw == null) {
    if (action.parked.length) {
      action.captured.push(...action.parked);
      action.parked = [];
    }
  } else if (action.parked.length > 0 && playedMonth != null && monthOf(draw) === playedMonth) {
    if (isFinalTurn) {
      action.captured.push(...action.parked, draw);
      action.parked = [];
    } else {
      next.field = [...next.field, ...action.parked, draw];
      action.parked = [];
      action.events.push("ppuk");
      if (!next.ppukMonths.includes(playedMonth)) next.ppukMonths.push(playedMonth);
      player.ppukCount += 1;
    }
  } else {
    if (action.parked.length) {
      action.captured.push(...action.parked);
      action.parked = [];
    }
    const drawMonth = monthOf(draw);
    const drawMatches = next.field.filter((id) => monthOf(id) === drawMonth);

    if (action.playedOnTwo && playedMonth != null && drawMonth === playedMonth && drawMatches.length > 0) {
      next.field = next.field.filter((id) => monthOf(id) !== drawMonth);
      action.captured.push(...drawMatches, draw);
      action.events.push("ttadak");
    } else if (
      action.playedMissed &&
      played != null &&
      drawMonth === playedMonth &&
      drawMatches.length === 1 &&
      drawMatches[0] === played
    ) {
      next.field = next.field.filter((id) => id !== played);
      action.captured.push(played, draw);
      action.events.push("jjok");
    } else if (drawMatches.length >= 3) {
      next.field = next.field.filter((id) => monthOf(id) !== drawMonth);
      action.captured.push(...drawMatches, draw);
      action.events.push("sweep");
      if (next.ppukMonths.includes(drawMonth)) {
        next.ppukMonths = next.ppukMonths.filter((m) => m !== drawMonth);
        action.events.push("ppuk-take");
      }
    } else if (drawMatches.length === 2) {
      if (drawChoice == null && player.human) {
        next.phase = "choose-draw";
        next.choice = drawMatches;
        next.message = `덱 ${hwatuLabel(draw)} 뒤집힘 · 먹을 바닥 패를 고르세요`;
        return next;
      }
      const chosen = drawMatches.find((id) => id === drawChoice) ?? pickBestCard(drawMatches);
      next.field = next.field.filter((id) => id !== chosen);
      action.captured.push(chosen, draw);
    } else if (drawMatches.length === 1) {
      next.field = next.field.filter((id) => id !== drawMatches[0]);
      action.captured.push(drawMatches[0], draw);
    } else {
      next.field = [...next.field, draw];
    }
  }

  // 판쓸이 (싹쓸이): table cleared with cards still left in the round
  if (hadFieldBeforeFlip && next.field.length === 0 && next.deck.length > 0 && !action.events.includes("ppuk")) {
    action.events.push("clear");
  }

  if (action.captured.length) {
    player.captured.push(...action.captured);
  }

  const steals = stealCountFor(action.events);
  if (steals > 0) {
    action.stolenPi = stealPiFromOpponents(next, player.id, steals);
  }

  next.choice = [];
  next.pendingHand = null;

  // 쓰리뻑 (3회 뻑 달성 시 즉시 승리)
  if (action.events.includes("ppuk") && player.ppukCount >= 3) {
    return pay(next, player.id, winThreshold(next.players), "쓰리뻑");
  }

  const playedText =
    action.bombMonth != null
      ? `${action.bombMonth}월 폭탄`
      : played != null
        ? hwatuLabel(played)
        : "빈 턴";
  const flipText = draw != null ? `덱 ${hwatuLabel(draw)}` : "덱 없음";
  const tag = eventTag(action.events);
  const stealText = action.stolenPi > 0 ? ` · 피 ${action.stolenPi}장 뺏음` : "";
  const outcome = tag
    ? `${tag}!${stealText}`
    : action.captured.length > 0
      ? `${action.captured.length}장 먹음`
      : "바닥에 깔림";
  pushLog(next, `${player.name}: ${playedText} + ${flipText} → ${outcome}`);
  next.phase = "resolve";
  return next;
}

function shouldAiGo(state: GsState, seat: GsPlayer, scoreTotal: number) {
  const threshold = winThreshold(state.players);
  if (!hasTurnsLeft(seat) || state.deck.length <= 2) return false;
  const threat = state.seats.some((other) => {
    if (other.id === seat.id) return false;
    const os = scoreSeat(other);
    return os.total >= threshold - 2 || os.brightCount >= 2 || os.piCount >= 9;
  });
  return scoreTotal < threshold + 3 && state.deck.length > 6 && seat.gos < 2 && !threat;
}

function passTurn(state: GsState) {
  state.turnAction = null;
  if (state.seats.every((seat) => !hasTurnsLeft(seat))) return finishNagari(state);
  let guard = 0;
  do {
    state.turn = (state.turn + 1) % state.seats.length;
    guard += 1;
  } while (!hasTurnsLeft(state.seats[state.turn]) && guard <= state.seats.length);
  if (!hasTurnsLeft(state.seats[state.turn])) return finishNagari(state);
  state.phase = "play";
  return state;
}

function afterResolve(state: GsState): GsState {
  const seat = state.seats[state.turn];
  const score = scoreSeat(seat);
  const threshold = winThreshold(state.players);
  if (score.total >= threshold && score.total > seat.scoreAtGo) {
    const canContinue = hasTurnsLeft(seat) && state.deck.length > 0;
    if (!canContinue) {
      return pay(state, seat.id, undefined, "마지막 패 승리");
    }
    if (!seat.human) {
      state.phase = "decide";
      return decideGo(state, shouldAiGo(state, seat, score.total));
    }
    state.turnAction = null;
    state.phase = "decide";
    state.message = `${score.total}점! 고 또는 스톱`;
    return state;
  }
  return passTurn(state);
}

export function decideGo(state: GsState, go: boolean): GsState {
  if (state.phase !== "decide") return state;
  const next = structuredClone(state);
  const seat = next.seats[next.turn];
  if (go) {
    seat.gos += 1;
    seat.scoreAtGo = scoreSeat(seat).total;
    pushLog(next, `${seat.name} ${seat.gos}고!`);
    return passTurn(next);
  }
  return pay(next, seat.id, undefined, "스톱");
}

function rankPlay(id: number, field: number[], choice: number | null) {
  const matches = field.filter((card) => monthOf(card) === monthOf(id));
  if (matches.length >= 3) return 100 + cardValue(id);
  if (matches.length === 1) return 50 + cardValue(matches[0]) + cardValue(id) * 0.4;
  if (matches.length === 2) return 40 + cardValue(choice ?? matches[0]) + cardValue(id) * 0.3;
  return -cardValue(id) * 0.5;
}

/** AI Stage 1: pick shake/bomb/free-flip or hand card, stopping at phase "flip". */
export function stepAiHand(state: GsState): GsState {
  if (state.phase !== "play" || state.seats[state.turn].human) return state;
  const next = structuredClone(state);
  const seat = next.seats[next.turn];

  for (const month of shakeMonths(seat)) {
    seat.shaken.push(month);
    seat.shakes += 1;
    pushLog(next, `${seat.name}: ${month}월 흔들기`);
  }

  const bomb = bombMonths(seat, next.field)[0];
  if (bomb != null) return bombGo(next, bomb);

  if (seat.hand.length === 0 && seat.freeFlips > 0) {
    return freeFlipGo(next);
  }

  let bestIndex = 0;
  let bestScore = -1e9;
  let bestChoice: number | null = null;
  seat.hand.forEach((id, index) => {
    const matches = next.field.filter((card) => monthOf(card) === monthOf(id));
    const choices = matches.length === 2 ? matches : [null];
    for (const choice of choices) {
      const score = rankPlay(id, next.field, choice);
      if (score > bestScore) {
        bestScore = score;
        bestIndex = index;
        bestChoice = choice;
      }
    }
  });

  // If AI has a free flip and every hand card misses the floor, use the free flip instead of throwing a card
  if (seat.freeFlips > 0 && bestScore < 0) {
    return freeFlipGo(next);
  }

  return playHand(next, bestIndex, bestChoice);
}

/** Advance one automatic step: AI hand -> flip -> resolve -> next turn. */
export function advanceGo(state: GsState): GsState {
  if (state.phase === "play" && !state.seats[state.turn].human) {
    return stepAiHand(state);
  }
  if (state.phase === "flip") {
    return flipDeck(state);
  }
  if (state.phase === "resolve") {
    return afterResolve(structuredClone(state));
  }
  return state;
}

export function continueGo(state: GsState, seed: number): GsState {
  const next = createGo(state.players === 3 ? 3 : 2, seed);
  next.seats.forEach((seat, index) => {
    seat.won = state.seats[index]?.won ?? 0;
  });
  next.peak = Math.max(state.peak, state.seats[0]?.won ?? 0);
  next.nagari = state.endedByNagari ? state.nagari : 0;
  if (state.winnerId != null && state.winnerId >= 0 && state.winnerId < next.seats.length) {
    next.turn = state.winnerId;
    if (next.turn !== 0) {
      next.message = `${next.seats[next.turn].name} 선! 차례를 기다리는 중`;
    }
  }
  if (next.nagari > 0) {
    next.message = `나가리 ×${nagariMultiplier(next.nagari)} 판! ${next.turn === 0 ? "낼 패를 고르세요" : `${next.seats[next.turn].name} 선`}`;
  }
  return next;
}

export function humanGo(state: GsState, handIndex: number, choice: number | null = null): GsState {
  if (state.phase === "choose-draw") {
    return flipDeck(state, choice);
  }
  if (!state.seats[state.turn].human) return state;
  return playHand(state, handIndex, choice);
}
