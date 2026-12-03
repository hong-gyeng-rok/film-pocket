/** Four-player riichi table. Empty seats are filled so the rules stay standard. */

import { shuffle } from "@/lib/rng";
import {
  canWin,
  doraKind,
  kindOf,
  scoreHand,
  shanten,
  suggestKind,
  tileName,
  waits,
  type Meld,
  type Score,
  type WinIn,
} from "./rules";

export type Length = "tonpuu" | "hanchan";
export type Difficulty = "easy" | "normal";
export type Style = "push" | "fold" | "balance";

export type CallKind = "ron" | "pon" | "kan" | "chi" | "pass";

export type Discard = { id: number; riichi: boolean };

export type Seat = {
  name: string;
  human: boolean;
  style: Style;
  points: number;
  hand: number[];
  melds: Meld[];
  discards: Discard[];
  riichi: boolean;
  ippatsu: boolean;
  furitenPass: boolean;
};

export type Pending = {
  from: number;
  id: number;
  seat: number;
  ron: boolean;
  pon: boolean;
  kan: boolean;
  chi: number[][];
};

export type WinView = {
  winner: number;
  from: number | null;
  score: Score;
  title: string;
  lines: string[];
};

export type MahjongState = {
  v: 1;
  phase: "discard" | "call" | "win" | "draw" | "between" | "match";
  seats: Seat[];
  wall: number[];
  drawAt: number;
  kan: number;
  dealer: number;
  kyoku: number;
  honba: number;
  sticks: number;
  turn: number;
  tsumo: number | null;
  last: { seat: number; id: number } | null;
  pending: Pending | null;
  result: WinView | null;
  message: string;
  length: Length;
  difficulty: Difficulty;
  invited: number;
  seed: number;
  rinshan: boolean;
};

const CAST: { name: string; style: Style }[] = [
  { name: "공격 정", style: "push" },
  { name: "안전 최", style: "fold" },
  { name: "균형 한", style: "balance" },
];

const START = 25000;

export function roundLabel(state: MahjongState) {
  const wind = state.kyoku < 4 ? "동" : "남";
  const num = (state.kyoku % 4) + 1;
  return `${wind}${num}국 ${state.honba}본장`;
}

export function indicators(state: MahjongState) {
  const shown: number[] = [];
  for (let i = 0; i <= state.kan && i < 5; i += 1) shown.push(kindOf(state.wall[122 + i * 2]));
  return shown;
}

export function uraIndicators(state: MahjongState) {
  const shown: number[] = [];
  for (let i = 0; i <= state.kan && i < 5; i += 1) shown.push(kindOf(state.wall[123 + i * 2]));
  return shown;
}

export function doraKinds(state: MahjongState) {
  return indicators(state).map(doraKind);
}

export function createMatch(invited: number, length: Length, difficulty: Difficulty, seed: number): MahjongState {
  const count = Math.max(1, Math.min(3, invited));
  const seats: Seat[] = [
    blank("나", true, "balance"),
    ...CAST.map((ai) => blank(ai.name, false, ai.style)),
  ];
  const state: MahjongState = {
    v: 1,
    phase: "between",
    seats,
    wall: [],
    drawAt: 0,
    kan: 0,
    dealer: 0,
    kyoku: 0,
    honba: 0,
    sticks: 0,
    turn: 0,
    tsumo: null,
    last: null,
    pending: null,
    result: null,
    message: count === 3 ? "네 자리입니다." : `고른 상대는 ${count}명. 리치는 네 명이 기준이라 빈자리는 AI가 채웁니다.`,
    length,
    difficulty,
    invited: count,
    seed,
    rinshan: false,
  };
  return deal(state, seed);
}

function blank(name: string, human: boolean, style: Style): Seat {
  return { name, human, style, points: START, hand: [], melds: [], discards: [], riichi: false, ippatsu: false, furitenPass: false };
}

export function deal(previous: MahjongState, seed: number): MahjongState {
  const state = structuredClone(previous) as MahjongState;
  const rnd = mulberry(seed);
  state.wall = shuffle(Array.from({ length: 136 }, (_, id) => id), rnd);
  state.drawAt = 0;
  state.kan = 0;
  state.rinshan = false;
  state.pending = null;
  state.result = null;
  state.last = null;
  state.seed = seed;
  for (const seat of state.seats) {
    seat.hand = [];
    seat.melds = [];
    seat.discards = [];
    seat.riichi = false;
    seat.ippatsu = false;
    seat.furitenPass = false;
  }
  for (let i = 0; i < 13; i += 1) {
    for (const seat of state.seats) seat.hand.push(state.wall[state.drawAt++]);
  }
  for (const seat of state.seats) seat.hand = sortIds(seat.hand);
  state.turn = state.dealer;
  state.tsumo = state.wall[state.drawAt++];
  state.phase = "discard";
  state.message = `${state.seats[state.dealer].name}의 패입니다. ${roundLabel(state)}`;
  return maybeAutoTsumo(state);
}

function mulberry(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) | 0;
    let t = Math.imul(value ^ (value >>> 15), 1 | value);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sortIds(ids: number[]) {
  return ids.slice().sort((a, b) => kindOf(a) - kindOf(b) || a - b);
}

function liveLeft(state: MahjongState) {
  return 122 - state.drawAt;
}

export function playerTiles(state: MahjongState, seat: number) {
  const hand = state.seats[seat].hand;
  return state.turn === seat && state.tsumo != null ? [...hand, state.tsumo] : hand.slice();
}

export function canTsumo(state: MahjongState, seat = state.turn) {
  if (state.phase !== "discard" || state.turn !== seat || state.tsumo == null) return false;
  return winPossible(state, seat, state.tsumo, true);
}

export function canRiichi(state: MahjongState, seat = state.turn) {
  const player = state.seats[seat];
  if (player.riichi || player.points < 1000 || state.tsumo == null) return false;
  if (player.melds.some((meld) => meld.type !== "ankan")) return false;
  return riichiDiscards(state, seat).length > 0;
}

export function riichiDiscards(state: MahjongState, seat: number) {
  const player = state.seats[seat];
  const tiles = playerTiles(state, seat);
  const open = player.melds.length;
  return tiles.filter((id) => {
    const copy = tiles.slice();
    copy.splice(copy.indexOf(id), 1);
    return shanten(copy.map(kindOf), open) === 0;
  });
}

export function discardTile(previous: MahjongState, tileId: number, riichi = false): MahjongState {
  const state = structuredClone(previous) as MahjongState;
  if (state.phase !== "discard") return previous;
  const seat = state.seats[state.turn];
  const fromTsumo = state.tsumo === tileId;
  const fromHand = seat.hand.includes(tileId);
  if (!fromTsumo && !fromHand) return previous;
  if (seat.riichi && state.tsumo != null && tileId !== state.tsumo) return previous;
  if (riichi && !riichiDiscards(previous, state.turn).includes(tileId)) return previous;
  if (fromTsumo) state.tsumo = null;
  else {
    seat.hand = seat.hand.filter((id) => id !== tileId);
    if (state.tsumo != null) seat.hand.push(state.tsumo);
    state.tsumo = null;
    seat.hand = sortIds(seat.hand);
  }
  if (riichi) {
    seat.points -= 1000;
    state.sticks += 1;
    seat.riichi = true;
    seat.ippatsu = true;
  }
  seat.discards.push({ id: tileId, riichi });
  state.last = { seat: state.turn, id: tileId };
  state.message = riichi ? `${seat.name} 리치` : `${seat.name} ${tileName(kindOf(tileId))}`;
  return openCalls(state);
}

function openCalls(state: MahjongState): MahjongState {
  const from = state.last?.seat ?? 0;
  const id = state.last?.id ?? 0;
  for (let step = 1; step < 4; step += 1) {
    const seat = (from + step) % 4;
    if (!canRon(state, seat, id)) continue;
    if (state.seats[seat].human) return ask(state, seat, id, from);
    return declareRon(state, seat);
  }
  for (let step = 1; step < 4; step += 1) {
    const seat = (from + step) % 4;
    const pon = canPon(state, seat, id);
    const kan = canDaimin(state, seat, id);
    if (!pon && !kan) continue;
    if (!state.seats[seat].human && !aiWantsPon(state, seat, id)) continue;
    if (state.seats[seat].human) return ask(state, seat, id, from);
    return ponOrKan(state, seat, aiPrefersKan(state, seat) && kan);
  }
  const next = (from + 1) % 4;
  const chi = chiOptions(state.seats[next].hand, kindOf(id));
  if (chi.length && (state.seats[next].human || aiWantsChi(state, next, id, chi))) {
    if (state.seats[next].human) return ask(state, next, id, from);
    return applyChi(state, next, chi[0]);
  }
  return drawNext(state, (from + 1) % 4);
}

function ask(state: MahjongState, seat: number, id: number, from: number): MahjongState {
  state.phase = "call";
  state.pending = {
    from,
    id,
    seat,
    ron: canRon(state, seat, id),
    pon: canPon(state, seat, id),
    kan: canDaimin(state, seat, id),
    chi: seat === (from + 1) % 4 ? chiOptions(state.seats[seat].hand, kindOf(id)) : [],
  };
  state.message = `${state.seats[seat].name}, ${tileName(kindOf(id))}에 울까요?`;
  return state;
}

export function passCall(previous: MahjongState): MahjongState {
  const state = structuredClone(previous) as MahjongState;
  const pending = state.pending;
  if (!pending) return previous;
  if (pending.ron) state.seats[pending.seat].furitenPass = true;
  state.pending = null;
  state.message = `${state.seats[pending.seat].name} 패스`;
  const from = pending.from;
  for (let step = (pending.seat - from + 4) % 4 + 1; step < 4; step += 1) {
    const seat = (from + step) % 4;
    if (canRon(state, seat, pending.id)) return state.seats[seat].human ? ask(state, seat, pending.id, from) : declareRon(state, seat);
  }
  return drawNext(state, (from + 1) % 4);
}

export function callRon(previous: MahjongState): MahjongState {
  if (!previous.pending?.ron) return previous;
  return declareRon(structuredClone(previous) as MahjongState, previous.pending.seat);
}

export function callPon(previous: MahjongState): MahjongState {
  if (!previous.pending?.pon) return previous;
  return ponOrKan(structuredClone(previous) as MahjongState, previous.pending.seat, false);
}

export function callKan(previous: MahjongState): MahjongState {
  if (!previous.pending?.kan) return previous;
  return ponOrKan(structuredClone(previous) as MahjongState, previous.pending.seat, true);
}

export function callChi(previous: MahjongState, pattern: number[]): MahjongState {
  if (!previous.pending?.chi.some((option) => option.join() === pattern.join())) return previous;
  return applyChi(structuredClone(previous) as MahjongState, previous.pending.seat, pattern);
}

export function callTsumo(previous: MahjongState): MahjongState {
  if (!canTsumo(previous)) return previous;
  return settle(structuredClone(previous) as MahjongState, previous.turn, null, true);
}

export function callAnkan(previous: MahjongState, kind: number): MahjongState {
  const state = structuredClone(previous) as MahjongState;
  if (state.phase !== "discard" || state.tsumo == null) return previous;
  const seat = state.seats[state.turn];
  const tiles = [...seat.hand, state.tsumo].filter((id) => kindOf(id) === kind);
  if (tiles.length < 4 || seat.riichi) return previous;
  const used = tiles.slice(0, 4);
  if (state.tsumo != null && used.includes(state.tsumo)) state.tsumo = null;
  seat.hand = seat.hand.filter((id) => !used.includes(id));
  if (state.tsumo != null) {
    seat.hand.push(state.tsumo);
    state.tsumo = null;
  }
  seat.melds.push({ type: "ankan", kinds: [kind, kind, kind, kind], from: -1 });
  clearIppatsu(state);
  state.message = `${seat.name} 안깡`;
  return rinshan(state);
}

function declareRon(state: MahjongState, seat: number) {
  const from = state.last?.seat ?? null;
  return settle(state, seat, from, false);
}

function ponOrKan(state: MahjongState, seat: number, kan: boolean) {
  const id = state.last?.id;
  if (id == null) return state;
  const player = state.seats[seat];
  const need = kan ? 3 : 2;
  const have = player.hand.filter((tile) => kindOf(tile) === kindOf(id));
  if (have.length < need) return state;
  const used = have.slice(0, need);
  player.hand = sortIds(player.hand.filter((tile) => !used.includes(tile)));
  player.melds.push({ type: kan ? "minkan" : "pon", kinds: Array(need + 1).fill(kindOf(id)), from: state.last?.seat ?? -1 });
  state.turn = seat;
  state.pending = null;
  state.last = null;
  clearIppatsu(state);
  if (kan) {
    state.message = `${player.name} 대명깡`;
    return rinshan(state);
  }
  state.tsumo = null;
  state.phase = "discard";
  state.message = `${player.name} 퐁`;
  return state;
}

function applyChi(state: MahjongState, seat: number, pattern: number[]) {
  const id = state.last?.id;
  if (id == null) return state;
  const player = state.seats[seat];
  const needed = pattern.filter((kind) => kind !== kindOf(id));
  const used: number[] = [];
  for (const kind of needed) {
    const tile = player.hand.find((candidate) => kindOf(candidate) === kind && !used.includes(candidate));
    if (tile == null) return state;
    used.push(tile);
  }
  player.hand = sortIds(player.hand.filter((tile) => !used.includes(tile)));
  player.melds.push({ type: "chi", kinds: [...pattern].sort((a, b) => a - b), from: state.last?.seat ?? -1 });
  state.turn = seat;
  state.pending = null;
  state.last = null;
  state.tsumo = null;
  state.phase = "discard";
  clearIppatsu(state);
  state.message = `${player.name} 치`;
  return state;
}

function rinshan(state: MahjongState) {
  if (state.kan >= 4) return exhaustive(state);
  const tile = state.wall[135 - state.kan];
  state.kan += 1;
  state.turn = state.turn;
  state.tsumo = tile;
  state.rinshan = true;
  state.phase = "discard";
  return maybeAutoTsumo(state);
}

function drawNext(state: MahjongState, seat: number) {
  if (liveLeft(state) <= 0) return exhaustive(state);
  const tile = state.wall[state.drawAt++];
  state.turn = seat;
  state.tsumo = tile;
  state.rinshan = false;
  state.phase = "discard";
  state.seats[seat].furitenPass = false;
  state.seats[seat].ippatsu = false;
  state.message = `${state.seats[seat].name}의 차례`;
  return maybeAutoTsumo(state);
}

function maybeAutoTsumo(state: MahjongState) {
  if (!state.seats[state.turn].human && canTsumo(state)) return settle(state, state.turn, null, true);
  return state;
}

function autoDiscard(state: MahjongState) {
  const seat = state.turn;
  const player = state.seats[seat];
  if (player.human || state.phase !== "discard") return state;
  const tiles = playerTiles(state, seat);
  if (player.riichi && state.tsumo != null) return discardTile(state, state.tsumo, false);
  const danger = dangerKinds(state, seat);
  const open = player.melds.length;
  const recommended = suggestKind(tiles.map(kindOf), open, player.style === "fold" || danger.length ? danger : []);
  const choice = tiles.find((id) => kindOf(id) === recommended) ?? tiles[tiles.length - 1];
  const riichi = !player.riichi && player.points >= 1000 && player.melds.every((meld) => meld.type === "ankan") && riichiDiscards(state, seat).includes(choice) && player.style !== "fold" && danger.length === 0;
  return discardTile(state, choice, riichi && state.difficulty === "normal" ? true : riichi && player.style === "push");
}

export function stepAI(previous: MahjongState): MahjongState {
  if (previous.phase === "discard" && !previous.seats[previous.turn].human) return autoDiscard(structuredClone(previous) as MahjongState);
  return previous;
}

function dangerKinds(state: MahjongState, seat: number) {
  return state.seats.filter((player, index) => index !== seat && player.riichi).flatMap((player) => player.discards.map((discard) => kindOf(discard.id)));
}

function settle(state: MahjongState, winner: number, from: number | null, tsumo: boolean) {
  const winId = tsumo ? state.tsumo : state.last?.id;
  if (winId == null) return state;
  const score = scoreHand(winInput(state, winner, winId, tsumo));
  if (!score) return state;
  const sticks = state.sticks * 1000;
  state.sticks = 0;
  const payments: { seat: number; pay: number }[] = [];
  if (tsumo) {
    for (let seat = 0; seat < 4; seat += 1) {
      if (seat === winner) continue;
      const base = winner === state.dealer ? score.otherPays : seat === state.dealer ? score.dealerPays : score.otherPays;
      payments.push({ seat, pay: base + 100 * state.honba });
    }
  } else if (from != null) {
    payments.push({ seat: from, pay: score.ron + 300 * state.honba });
  }
  for (const payment of payments) {
    state.seats[payment.seat].points -= payment.pay;
    state.seats[winner].points += payment.pay;
  }
  state.seats[winner].points += sticks;
  const lines = score.yaku.map((hit) => `${hit.name} ${hit.han >= 13 ? "역만" : `${hit.han}판`}`);
  if (score.fu) lines.push(`${score.han}판 ${score.fu}부`);
  lines.push(...payments.map((payment) => `${state.seats[payment.seat].name} ${payment.pay}`));
  if (sticks) lines.push(`리치 봉 ${sticks}`);
  state.result = { winner, from, score, title: `${state.seats[winner].name} ${tsumo ? "쯔모" : "론"}`, lines };
  state.phase = "win";
  state.pending = null;
  const gained = payments.reduce((sum, payment) => sum + payment.pay, 0) + sticks;
  state.message = `${state.seats[winner].name} +${gained}`;
  state.turn = winner;
  return state;
}

export function nextHand(previous: MahjongState, seed: number) {
  const state = structuredClone(previous) as MahjongState;
  if (state.phase === "draw") return deal(state, seed);
  if (state.phase === "win" && state.result) {
    if (state.result.winner === state.dealer) state.honba += 1;
    else {
      state.honba = 0;
      state.dealer = (state.dealer + 1) % 4;
      state.kyoku += 1;
    }
  }
  if (state.kyoku >= (state.length === "tonpuu" ? 4 : 8)) {
    state.phase = "match";
    state.message = "국이 끝났습니다";
    return state;
  }
  return deal(state, seed);
}

function exhaustive(state: MahjongState) {
  const tenpai = state.seats.map((seat) => shanten(seat.hand.map(kindOf), seat.melds.length) === 0);
  const ready = tenpai.filter(Boolean).length;
  if (ready > 0 && ready < 4) {
    const pay = 3000 / (4 - ready);
    const take = 3000 / ready;
    state.seats.forEach((seat, index) => {
      seat.points += tenpai[index] ? take : -pay;
    });
  }
  state.honba += 1;
  if (!tenpai[state.dealer]) {
    state.dealer = (state.dealer + 1) % 4;
    state.kyoku += 1;
  }
  state.phase = state.kyoku >= (state.length === "tonpuu" ? 4 : 8) ? "match" : "draw";
  state.message = ready === 0 || ready === 4 ? "유국" : `유국 · 텐파이 ${ready}명`;
  state.result = null;
  return state;
}

function winInput(state: MahjongState, seat: number, winId: number, tsumo: boolean): WinIn {
  const player = state.seats[seat];
  const concealedIds = tsumo ? [...player.hand, winId] : [...player.hand, winId];
  return {
    concealed: concealedIds.map(kindOf),
    melds: player.melds,
    win: kindOf(winId),
    tsumo,
    riichi: player.riichi,
    ippatsu: player.ippatsu,
    rinshan: state.rinshan && tsumo,
    haitei: liveLeft(state) <= 0,
    chankan: false,
    seat: (seat - state.dealer + 4) % 4,
    round: state.kyoku < 4 ? 0 : 1,
    dora: doraKinds(state),
    ura: uraIndicators(state).map(doraKind),
    dealer: seat === state.dealer,
  };
}

function canRon(state: MahjongState, seat: number, id: number) {
  if (seat === state.last?.seat) return false;
  const player = state.seats[seat];
  const kinds = player.hand.map(kindOf);
  if (shanten([...kinds, kindOf(id)], player.melds.length) >= 0) return false;
  if (!winPossible(state, seat, id, false)) return false;
  const waiting = waits(kinds, player.melds.length);
  const own = player.discards.some((discard) => waiting.includes(kindOf(discard.id)));
  if (own || player.furitenPass) return false;
  return true;
}

function winPossible(state: MahjongState, seat: number, id: number, tsumo: boolean) {
  const player = state.seats[seat];
  const concealed = (tsumo ? [...player.hand, id] : [...player.hand, id]).map(kindOf);
  return canWin({
    concealed,
    melds: player.melds,
    win: kindOf(id),
    tsumo,
    riichi: player.riichi,
    ippatsu: player.ippatsu,
    rinshan: state.rinshan && tsumo,
    haitei: liveLeft(state) <= 0,
    chankan: false,
    seat: (seat - state.dealer + 4) % 4,
    round: state.kyoku < 4 ? 0 : 1,
    dora: doraKinds(state),
    ura: uraIndicators(state).map(doraKind),
    dealer: seat === state.dealer,
  });
}

function canPon(state: MahjongState, seat: number, id: number) {
  if (state.seats[seat].riichi) return false;
  return state.seats[seat].hand.filter((tile) => kindOf(tile) === kindOf(id)).length >= 2;
}

function canDaimin(state: MahjongState, seat: number, id: number) {
  if (state.seats[seat].riichi) return false;
  return state.seats[seat].hand.filter((tile) => kindOf(tile) === kindOf(id)).length >= 3;
}

function chiOptions(hand: number[], discardKind: number) {
  if (discardKind >= 27) return [];
  const have = new Set(hand.map(kindOf));
  const number = discardKind % 9;
  const base = discardKind - number;
  const patterns = [
    [number - 2, number - 1, number],
    [number - 1, number, number + 1],
    [number, number + 1, number + 2],
  ];
  return patterns
    .filter((pattern) => pattern.every((value) => value >= 0 && value <= 8))
    .map((pattern) => pattern.map((value) => base + value))
    .filter((kinds) => kinds.filter((kind) => kind !== discardKind).every((kind) => have.has(kind)));
}

function aiWantsPon(state: MahjongState, seat: number, id: number) {
  const player = state.seats[seat];
  if (player.style === "fold" && state.seats.some((other, index) => index !== seat && other.riichi)) return false;
  const before = shanten(player.hand.map(kindOf), player.melds.length);
  const removed = removeKind(player.hand, kindOf(id), 2);
  const after = shanten(removed.map(kindOf), player.melds.length + 1);
  const yakuhai = kindOf(id) >= 31 || kindOf(id) === 27 + ((seat - state.dealer + 4) % 4);
  return after < before || (yakuhai && after <= before);
}

function aiPrefersKan(state: MahjongState, seat: number) {
  return state.seats[seat].style === "push";
}

function aiWantsChi(state: MahjongState, seat: number, id: number, options: number[][]) {
  const player = state.seats[seat];
  if (player.style === "fold") return false;
  const before = shanten(player.hand.map(kindOf), player.melds.length);
  return options.some((pattern) => {
    let hand = player.hand.slice();
    for (const kind of pattern.filter((item) => item !== kindOf(id))) hand = removeKind(hand, kind, 1);
    return shanten(hand.map(kindOf), player.melds.length + 1) < before;
  });
}

function removeKind(ids: number[], kind: number, count: number) {
  const next = ids.slice();
  for (let i = 0; i < count; i += 1) {
    const index = next.findIndex((id) => kindOf(id) === kind);
    if (index >= 0) next.splice(index, 1);
  }
  return next;
}

function clearIppatsu(state: MahjongState) {
  for (const seat of state.seats) seat.ippatsu = false;
}

export function ankanKinds(state: MahjongState, seat = state.turn) {
  if (state.phase !== "discard" || state.turn !== seat || state.seats[seat].riichi) return [];
  const tiles = playerTiles(state, seat);
  const kinds = [...new Set(tiles.map(kindOf))];
  return kinds.filter((kind) => tiles.filter((id) => kindOf(id) === kind).length >= 4);
}

export function hint(state: MahjongState) {
  if (state.phase !== "discard" || !state.seats[state.turn].human) return "";
  const tiles = playerTiles(state, state.turn);
  const open = state.seats[state.turn].melds.length;
  const recommend = suggestKind(tiles.map(kindOf), open, dangerKinds(state, state.turn));
  const rest = tiles.slice();
  rest.splice(rest.findIndex((id) => kindOf(id) === recommend), 1);
  const ready = waits(rest.map(kindOf), open);
  const distance = shanten(rest.map(kindOf), open);
  if (distance < 0) return "이미 화료할 수 있어요";
  if (distance === 0) return `추천 ${tileName(recommend)} · 대기 ${ready.map(tileName).join(" ") || "확인"}`;
  return `추천 ${tileName(recommend)} · 샹텐 ${distance}`;
}
