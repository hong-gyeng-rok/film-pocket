/** Japanese riichi: agari, shanten, yaku, and han/fu scoring. */

export type MeldType = "chi" | "pon" | "minkan" | "ankan" | "kakan";

export type Meld = {
  type: MeldType;
  kinds: number[];
  from: number;
};

export type YakuHit = { id: string; name: string; han: number };

export type Score = {
  yaku: YakuHit[];
  han: number;
  fu: number;
  yakuman: number;
  ron: number;
  dealerPays: number;
  otherPays: number;
  total: number;
};

export type WinIn = {
  concealed: number[];
  melds: Meld[];
  win: number;
  tsumo: boolean;
  riichi: boolean;
  ippatsu: boolean;
  rinshan: boolean;
  haitei: boolean;
  chankan: boolean;
  seat: number;
  round: number;
  dora: number[];
  ura: number[];
  dealer: boolean;
};

const TERMINALS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

type Group = { type: "chi" | "pon"; kinds: number[]; tookWin: boolean };
type Shape = { groups: Group[]; pair: number; pairTook: boolean };

export function kindOf(id: number) {
  return Math.floor(id / 4);
}

export function tileName(kind: number) {
  if (kind < 27) return `${(kind % 9) + 1}${"만통삭"[Math.floor(kind / 9)]}`;
  return "동남서북백발중"[kind - 27] ?? "";
}

export function doraKind(indicator: number) {
  if (indicator < 27) return indicator - (indicator % 9) + ((indicator % 9 + 1) % 9);
  if (indicator < 31) return 27 + ((indicator - 27 + 1) % 4);
  return 31 + ((indicator - 31 + 1) % 3);
}

export function countsOf(kinds: number[]) {
  const counts = Array(34).fill(0) as number[];
  for (const kind of kinds) counts[kind] += 1;
  return counts;
}

export function isHonor(kind: number) {
  return kind >= 27;
}

export function isTerminal(kind: number) {
  return kind < 27 && (kind % 9 === 0 || kind % 9 === 8);
}

export function isSimple(kind: number) {
  return kind < 27 && kind % 9 > 0 && kind % 9 < 8;
}

export function isChiitoitsu(counts: number[]) {
  const used = counts.filter((count) => count > 0);
  return counts.reduce((sum, count) => sum + count, 0) === 14 && used.length === 7 && used.every((count) => count === 2);
}

export function isKokushi(counts: number[]) {
  if (counts.reduce((sum, count) => sum + count, 0) !== 14) return false;
  let pair = 0;
  for (const kind of TERMINALS) {
    if (counts[kind] <= 0 || counts[kind] > 2) return false;
    if (counts[kind] === 2) pair += 1;
  }
  return pair === 1 && counts.every((count, kind) => TERMINALS.includes(kind) || count === 0);
}

export function kokushiThirteen(counts: number[], win: number) {
  if (!isKokushi(counts) || counts[win] < 1) return false;
  const without = counts.slice();
  without[win] -= 1;
  return TERMINALS.every((kind) => without[kind] === 1);
}

function decompositions(countsIn: number[], setsNeeded: number, win: number): Shape[] {
  const counts = countsIn.slice();
  const found: Shape[] = [];
  const walk = (need: number, pair: number, pairTook: boolean, groups: Group[], winLeft: number) => {
    const idx = counts.findIndex((count) => count > 0);
    if (idx < 0) {
      if (need === 0 && pair >= 0 && winLeft === 0) {
        found.push({
          groups: groups.map((group) => ({ ...group, kinds: group.kinds.slice() })),
          pair,
          pairTook,
        });
      }
      return;
    }
    if (pair < 0 && counts[idx] >= 2) {
      const took = idx === win && winLeft > 0;
      counts[idx] -= 2;
      walk(need, idx, took, groups, winLeft - (took ? 1 : 0));
      counts[idx] += 2;
    }
    if (need > 0 && counts[idx] >= 3) {
      const took = idx === win && winLeft > 0;
      counts[idx] -= 3;
      groups.push({ type: "pon", kinds: [idx, idx, idx], tookWin: took });
      walk(need - 1, pair, pairTook, groups, winLeft - (took ? 1 : 0));
      groups.pop();
      counts[idx] += 3;
    }
    if (need > 0 && idx < 27 && idx % 9 <= 6 && counts[idx + 1] > 0 && counts[idx + 2] > 0) {
      const kinds = [idx, idx + 1, idx + 2];
      const took = kinds.includes(win) && winLeft > 0;
      counts[idx] -= 1;
      counts[idx + 1] -= 1;
      counts[idx + 2] -= 1;
      groups.push({ type: "chi", kinds, tookWin: took });
      walk(need - 1, pair, pairTook, groups, winLeft - (took ? 1 : 0));
      groups.pop();
      counts[idx] += 1;
      counts[idx + 1] += 1;
      counts[idx + 2] += 1;
    }
  };
  walk(setsNeeded, -1, false, [], 1);
  return found;
}

function standardShanten(countsIn: number[], openMelds: number) {
  const counts = countsIn.slice();
  let best = 8;
  const dfs = (idx: number, sets: number, partial: number, head: number) => {
    if (sets + partial > 4) return;
    while (idx < 34 && counts[idx] === 0) idx += 1;
    if (idx >= 34) {
      best = Math.min(best, 8 - sets * 2 - partial - head);
      return;
    }
    if (counts[idx] >= 3) {
      counts[idx] -= 3;
      dfs(idx, sets + 1, partial, head);
      counts[idx] += 3;
    }
    if (idx < 27 && idx % 9 <= 6 && counts[idx + 1] > 0 && counts[idx + 2] > 0) {
      counts[idx] -= 1;
      counts[idx + 1] -= 1;
      counts[idx + 2] -= 1;
      dfs(idx, sets + 1, partial, head);
      counts[idx] += 1;
      counts[idx + 1] += 1;
      counts[idx + 2] += 1;
    }
    if (head === 0 && counts[idx] >= 2) {
      counts[idx] -= 2;
      dfs(idx, sets, partial, 1);
      counts[idx] += 2;
    }
    if (counts[idx] >= 2 && sets + partial < 4) {
      counts[idx] -= 2;
      dfs(idx, sets, partial + 1, head);
      counts[idx] += 2;
    }
    if (idx < 27 && sets + partial < 4 && idx % 9 <= 7 && counts[idx + 1] > 0) {
      counts[idx] -= 1;
      counts[idx + 1] -= 1;
      dfs(idx, sets, partial + 1, head);
      counts[idx] += 1;
      counts[idx + 1] += 1;
    }
    if (idx < 27 && sets + partial < 4 && idx % 9 <= 6 && counts[idx + 2] > 0) {
      counts[idx] -= 1;
      counts[idx + 2] -= 1;
      dfs(idx, sets, partial + 1, head);
      counts[idx] += 1;
      counts[idx + 2] += 1;
    }
    const keep = counts[idx];
    counts[idx] = 0;
    dfs(idx + 1, sets, partial, head);
    counts[idx] = keep;
  };
  dfs(0, openMelds, 0, 0);
  return best;
}

function chiitoiShanten(counts: number[]) {
  let pairs = 0;
  let kinds = 0;
  for (const count of counts) {
    if (count <= 0) continue;
    kinds += 1;
    if (count >= 2) pairs += 1;
    if (count === 4) pairs += 1;
  }
  let value = 6 - pairs;
  if (kinds < 7) value += 7 - kinds;
  return value;
}

function kokushiShanten(counts: number[]) {
  let unique = 0;
  let pair = false;
  for (const kind of TERMINALS) {
    if (counts[kind] > 0) unique += 1;
    if (counts[kind] >= 2) pair = true;
  }
  return 13 - unique - (pair ? 1 : 0);
}

export function shanten(kinds: number[], openMelds = 0) {
  const counts = countsOf(kinds);
  const standard = standardShanten(counts, openMelds);
  if (openMelds > 0) return standard;
  return Math.min(standard, chiitoiShanten(counts), kokushiShanten(counts));
}

export function waits(kinds: number[], openMelds = 0) {
  if (shanten(kinds, openMelds) !== 0) return [];
  const ready: number[] = [];
  for (let kind = 0; kind < 34; kind += 1) {
    if (kinds.filter((tile) => tile === kind).length >= 4) continue;
    if (shanten([...kinds, kind], openMelds) < 0) ready.push(kind);
  }
  return ready;
}

function tileList(input: WinIn) {
  const kinds = [...input.concealed];
  for (const meld of input.melds) {
    const copies = meld.type === "chi" ? 3 : 4;
    for (let i = 0; i < (meld.type === "pon" ? 3 : copies); i += 1) kinds.push(meld.type === "chi" ? meld.kinds[i] : meld.kinds[0]);
  }
  return kinds;
}

function isOpen(input: WinIn) {
  return input.melds.some((meld) => meld.type !== "ankan");
}

function valueTiles(input: WinIn) {
  return new Set([input.seat + 27, input.round + 27, 31, 32, 33]);
}

function classifyWait(low: number, mid: number, high: number, win: number) {
  if (win === mid) return "kanchan" as const;
  if (win === low && (low % 9) === 6) return "penchan" as const;
  if (win === high && (high % 9) === 2) return "penchan" as const;
  if (win === low || win === high) return "ryanmen" as const;
  return "other" as const;
}

function waitKind(input: WinIn, group: Group) {
  if (group.type !== "chi" || !group.tookWin) return "other" as const;
  const [low, mid, high] = [...group.kinds].sort((a, b) => a - b);
  return classifyWait(low, mid, high, input.win);
}

function concealedTriplets(input: WinIn, shape: Shape) {
  let count = input.melds.filter((meld) => meld.type === "ankan").length;
  for (const group of shape.groups) {
    if (group.type !== "pon") continue;
    if (group.tookWin && !input.tsumo) continue;
    count += 1;
  }
  return count;
}

function fuOf(input: WinIn, shape: Shape) {
  const open = isOpen(input);
  const wait = shape.pairTook ? "tanki" : shape.groups.filter((group) => group.tookWin).map((group) => waitKind(input, group))[0];
  const pinfu = !open && shape.groups.length === 4 && shape.groups.every((group) => group.type === "chi") && wait === "ryanmen" && !valueTiles(input).has(shape.pair);
  if (isChiitoitsu(countsOf(input.concealed)) && input.melds.length === 0 && shape.groups.length === 0) return 25;
  let fu = 20;
  if (input.tsumo && !pinfu) fu += 2;
  if (!input.tsumo && !open) fu += 10;
  if (valueTiles(input).has(shape.pair)) fu += 2;
  if (shape.pair === 27 + input.seat && shape.pair === 27 + input.round) fu += 2;
  for (const group of shape.groups) {
    if (group.type !== "pon") continue;
    const major = isTerminal(group.kinds[0]) || isHonor(group.kinds[0]);
    const opened = group.tookWin && !input.tsumo;
    fu += opened ? (major ? 4 : 2) : major ? 8 : 4;
  }
  for (const meld of input.melds) {
    if (meld.type === "chi") continue;
    const major = isTerminal(meld.kinds[0]) || isHonor(meld.kinds[0]);
    fu += meld.type === "ankan" ? (major ? 32 : 16) : major ? 8 : 4;
  }
  if (wait === "tanki" || wait === "kanchan" || wait === "penchan") fu += 2;
  if (open && fu === 20) fu = 30;
  return Math.ceil(fu / 10) * 10;
}

function doraCount(input: WinIn) {
  const targets = [...input.dora, ...(input.riichi ? input.ura : [])];
  return tileList(input).filter((kind) => targets.includes(kind)).length;
}

function ceil100(value: number) {
  return Math.ceil(value / 100) * 100;
}

function limitLevel(han: number, fu: number) {
  if (han >= 13) return 5;
  if (han >= 11) return 4;
  if (han >= 8) return 3;
  if (han >= 6) return 2;
  if (han >= 5 || ceil100(fu * 2 ** (han + 2) * 4) >= 8000) return 1;
  return 0;
}

const LIMITS = [
  { ron: 8000, other: 2000, dealer: 4000, each: 4000 },
  { ron: 12000, other: 3000, dealer: 6000, each: 6000 },
  { ron: 16000, other: 4000, dealer: 8000, each: 8000 },
  { ron: 24000, other: 6000, dealer: 12000, each: 12000 },
  { ron: 32000, other: 8000, dealer: 16000, each: 16000 },
  { ron: 64000, other: 16000, dealer: 32000, each: 32000 },
];

function price(input: WinIn, yaku: YakuHit[], fu: number, yakuman: number): Score {
  const han = yaku.reduce((sum, hit) => sum + (hit.han >= 13 ? 0 : hit.han), 0);
  const level = yakuman > 0 ? 5 : limitLevel(han, fu);
  const rank = yakuman > 1 ? 6 : level;
  let ron = 0;
  let dealerPays = 0;
  let otherPays = 0;
  if (rank > 0) {
    const row = LIMITS[rank - 1];
    ron = input.dealer ? Math.floor(row.ron * 1.5) : row.ron;
    dealerPays = row.dealer;
    otherPays = input.dealer ? row.each : row.other;
  } else {
    const basic = fu * 2 ** (han + 2);
    ron = input.dealer ? ceil100(basic * 6) : ceil100(basic * 4);
    dealerPays = ceil100(basic * 2);
    otherPays = ceil100(basic * (input.dealer ? 2 : 1));
  }
  const total = input.tsumo ? (input.dealer ? otherPays * 3 : dealerPays + otherPays * 2) : ron;
  return { yaku, han: yakuman ? yakuman * 13 : han, fu: yakuman ? 0 : fu, yakuman, ron, dealerPays, otherPays, total };
}

function push(yaku: YakuHit[], id: string, name: string, han: number) {
  if (han > 0) yaku.push({ id, name, han });
}

function scoreChiitoi(input: WinIn, counts: number[]): Score | null {
  if (!isChiitoitsu(counts) || input.melds.length) return null;
  const yaku: YakuHit[] = [];
  const tiles = input.concealed;
  const closed = true;
  if (input.riichi) push(yaku, "riichi", "리치", 1);
  if (input.tsumo) push(yaku, "tsumo", "멘젠쯔모", 1);
  if (input.ippatsu) push(yaku, "ippatsu", "일발", 1);
  if (input.haitei) push(yaku, input.tsumo ? "haitei" : "houtei", input.tsumo ? "해저로월" : "하저로어", 1);
  push(yaku, "chiitoi", "치또이츠", 2);
  if (tiles.every(isSimple)) push(yaku, "tanyao", "탕야오", 1);
  addSuits(yaku, tiles, closed);
  if (tiles.every((kind) => isTerminal(kind) || isHonor(kind))) push(yaku, "honroutou", "혼노두", 2);
  if (!yaku.some((hit) => hit.id !== "dora")) return null;
  const dora = doraCount(input);
  if (dora) yaku.push({ id: "dora", name: "도라", han: dora });
  return price(input, yaku, 25, 0);
}

function addSuits(yaku: YakuHit[], tiles: number[], closed: boolean) {
  const suits = new Set(tiles.filter((kind) => kind < 27).map((kind) => Math.floor(kind / 9)));
  const honors = tiles.some(isHonor);
  if (suits.size === 1 && honors) push(yaku, "honitsu", "혼일색", closed ? 3 : 2);
  if (suits.size === 1 && !honors) push(yaku, "chinitsu", "청일색", closed ? 6 : 5);
  if (suits.size === 0 && honors) push(yaku, "tsuuiisou", "자일색", 13);
  if (tiles.every(isTerminal)) push(yaku, "chinroutou", "청노두", 13);
}

function scoreShape(input: WinIn, shape: Shape): Score | null {
  const yaku: YakuHit[] = [];
  const closed = !isOpen(input);
  const chis = [
    ...shape.groups.filter((group) => group.type === "chi").map((group) => [...group.kinds].sort((a, b) => a - b)),
    ...input.melds.filter((meld) => meld.type === "chi").map((meld) => [...meld.kinds].sort((a, b) => a - b)),
  ];
  const ponKinds = [
    ...shape.groups.filter((group) => group.type === "pon").map((group) => group.kinds[0]),
    ...input.melds.filter((meld) => meld.type !== "chi").map((meld) => meld.kinds[0]),
  ];
  const tiles = tileList(input);
  if (input.riichi && closed) push(yaku, "riichi", "리치", 1);
  if (input.tsumo && closed) push(yaku, "tsumo", "멘젠쯔모", 1);
  if (input.ippatsu) push(yaku, "ippatsu", "일발", 1);
  if (input.rinshan) push(yaku, "rinshan", "영상개화", 1);
  if (input.haitei) push(yaku, input.tsumo ? "haitei" : "houtei", input.tsumo ? "해저로월" : "하저로어", 1);
  if (input.chankan) push(yaku, "chankan", "창깡", 1);
  if (tiles.every(isSimple)) push(yaku, "tanyao", "탕야오", 1);

  for (const kind of [31, 32, 33]) {
    if (ponKinds.includes(kind)) push(yaku, `dragon-${kind}`, tileName(kind), 1);
  }
  if (ponKinds.includes(27 + input.seat)) push(yaku, "seat", `자풍 ${tileName(27 + input.seat)}`, 1);
  if (ponKinds.includes(27 + input.round)) push(yaku, "round", `장풍 ${tileName(27 + input.round)}`, 1);

  const copies = new Map<string, number>();
  for (const chi of chis) copies.set(chi.join(","), (copies.get(chi.join(",")) ?? 0) + 1);
  const repeated = [...copies.values()];
  if (closed && (repeated.filter((count) => count >= 2).length >= 2 || repeated.some((count) => count >= 4))) push(yaku, "ryanpeikou", "양배구", 3);
  else if (closed && repeated.some((count) => count >= 2)) push(yaku, "iipeikou", "이페코", 1);

  for (let start = 0; start < 9; start += 1) {
    if ([0, 1, 2].every((suit) => chis.some((chi) => chi[0] === suit * 9 + start))) push(yaku, `sanshoku-${start}`, "삼색동순", closed ? 2 : 1);
  }
  for (let suit = 0; suit < 3; suit += 1) {
    const bases = new Set(chis.filter((chi) => Math.floor(chi[0] / 9) === suit).map((chi) => chi[0] % 9));
    if (bases.has(0) && bases.has(3) && bases.has(6)) push(yaku, `ittsu-${suit}`, "일기통관", closed ? 2 : 1);
  }
  for (let number = 0; number < 9; number += 1) {
    if ([0, 1, 2].every((suit) => ponKinds.includes(suit * 9 + number))) push(yaku, `doukou-${number}`, "삼색동각", 2);
  }
  if (ponKinds.length === 4) push(yaku, "toitoi", "또이또이", 2);

  const ankou = concealedTriplets(input, shape);
  if (ankou >= 4 && (input.tsumo || shape.pairTook)) push(yaku, "suuankou", "사암각", 13);
  else if (ankou === 3) push(yaku, "sanankou", "삼암각", 2);
  const kans = input.melds.filter((meld) => meld.type === "ankan" || meld.type === "minkan" || meld.type === "kakan").length;
  if (kans >= 3) push(yaku, "sankantsu", "산깡쯔", 2);

  addSuits(yaku, tiles, closed);
  const bodies = [...chis, ...ponKinds.map((kind) => [kind, kind, kind])];
  const touched = (kinds: number[]) => kinds.some((kind) => isTerminal(kind) || isHonor(kind));
  const ended = (kinds: number[]) => kinds.some(isTerminal);
  if (bodies.length === 4 && bodies.every(touched) && (isTerminal(shape.pair) || isHonor(shape.pair)) && tiles.some(isSimple)) {
    push(yaku, "chanta", "찬타", closed ? 2 : 1);
  }
  if (bodies.length === 4 && bodies.every(ended) && isTerminal(shape.pair) && tiles.every((kind) => !isHonor(kind)) && tiles.some(isSimple)) {
    push(yaku, "junchan", "준찬", closed ? 3 : 2);
  }
  if (tiles.every((kind) => isTerminal(kind) || isHonor(kind)) && tiles.some(isHonor) && tiles.some(isTerminal)) push(yaku, "honroutou", "혼노두", 2);

  const dragons = [31, 32, 33].filter((kind) => ponKinds.includes(kind));
  if (dragons.length === 3) push(yaku, "daisangen", "대삼원", 13);
  else if (dragons.length === 2 && [31, 32, 33].includes(shape.pair)) push(yaku, "shousangen", "소삼원", 2);

  const wait = shape.pairTook ? "tanki" : shape.groups.filter((group) => group.tookWin).map((group) => waitKind(input, group))[0];
  if (closed && shape.groups.length === 4 && shape.groups.every((group) => group.type === "chi") && wait === "ryanmen" && !valueTiles(input).has(shape.pair)) {
    push(yaku, "pinfu", "핑후", 1);
  }

  const monsters = yaku.filter((hit) => hit.han >= 13);
  if (monsters.length) return price(input, dedupe(monsters), 0, monsters.reduce((sum, hit) => sum + hit.han / 13, 0));
  if (!yaku.length) return null;
  const named = dedupe(yaku);
  const dora = doraCount(input);
  if (dora) named.push({ id: "dora", name: "도라", han: dora });
  return price(input, named, fuOf(input, shape), 0);
}

function dedupe(yaku: YakuHit[]) {
  const seen = new Set<string>();
  return yaku.filter((hit) => (seen.has(hit.id) ? false : Boolean(seen.add(hit.id))));
}

export function scoreHand(input: WinIn): Score | null {
  const counts = countsOf(input.concealed);
  if (input.melds.length === 0 && isKokushi(counts)) {
    const thirteen = kokushiThirteen(counts, input.win);
    return price(input, [{ id: "kokushi", name: thirteen ? "국사무쌍 13면" : "국사무쌍", han: thirteen ? 26 : 13 }], 0, thirteen ? 2 : 1);
  }
  let best: Score | null = scoreChiitoi(input, counts);
  for (const shape of decompositions(counts, 4 - input.melds.length, input.win)) {
    const scored = scoreShape(input, shape);
    if (scored && (!best || scored.total > best.total)) best = scored;
  }
  return best;
}

export function canWin(input: WinIn) {
  return scoreHand(input) != null;
}

export const YAKU_HELP: { name: string; han: string; text: string }[] = [
  { name: "리치", han: "1", text: "멘젠으로 텐파이를 선언하고 1000점을 겁니다. 이후에는 뽑은 패만 버립니다." },
  { name: "멘젠쯔모", han: "1", text: "울지 않은 패를 스스로 뽑아 화료합니다." },
  { name: "핑후", han: "1", text: "멘젠이고 몸통이 전부 슌쯔이며, 머리가 역패가 아니고 양면대기입니다." },
  { name: "탕야오", han: "1", text: "1·9와 자패 없이 2부터 8만. 식탁에 붙여도 됩니다." },
  { name: "역패", han: "1", text: "백·발·중, 자풍, 장풍의 커쯔. 자풍이 곧 장풍이면 2판." },
  { name: "이페코", han: "1", text: "멘젠에서 같은 슌쯔가 두 벌." },
  { name: "양배구", han: "3", text: "멘젠에서 이페코가 두 벌." },
  { name: "치또이츠", han: "2", text: "서로 다른 머리 일곱 개." },
  { name: "삼색동순", han: "2/1", text: "같은 숫자 슌쯔를 만·통·삭으로. 울면 1판." },
  { name: "일기통관", han: "2/1", text: "한 패로 123·456·789. 울면 1판." },
  { name: "또이또이", han: "2", text: "커쯔 네 개와 머리." },
  { name: "삼암각", han: "2", text: "숨긴 커쯔 세 개." },
  { name: "혼일색", han: "3/2", text: "숫자패 한 가지와 자패. 울면 2판." },
  { name: "청일색", han: "6/5", text: "숫자패 한 가지만. 울면 5판." },
  { name: "찬타", han: "2/1", text: "모든 몸통에 1·9나 자패. 가운데 숫자도 있어야 합니다." },
  { name: "준찬", han: "3/2", text: "모든 몸통에 1·9. 자패는 없습니다." },
  { name: "혼노두", han: "2", text: "1·9와 자패만." },
  { name: "소삼원", han: "2", text: "삼원패 커쯔 둘과 나머지 삼원패 머리." },
  { name: "도라", han: "+1", text: "표시패의 다음 패. 리치면 뒷도라도. 역이 없으면 도라만으로 못 이깁니다." },
  { name: "국사무쌍", han: "역만", text: "노두 열세 종을 모으고 하나를 머리로. 13면 대기는 더블 역만." },
  { name: "사암각", han: "역만", text: "숨긴 커쯔 네 개. 론은 머리 대기일 때만." },
  { name: "대삼원", han: "역만", text: "백·발·중을 모두 커쯔로." },
  { name: "자일색", han: "역만", text: "자패만." },
  { name: "청노두", han: "역만", text: "1과 9만." },
];

export function suggestKind(kinds: number[], openMelds: number, danger: number[]) {
  let best = kinds[0] ?? 0;
  let bestScore = -Infinity;
  for (const kind of [...new Set(kinds)]) {
    const next = kinds.slice();
    next.splice(next.indexOf(kind), 1);
    const after = shanten(next, openMelds);
    const outs = after <= 0 ? waits(next, openMelds).length : 0;
    const safe = danger.includes(kind) ? 4 : 0;
    const score = -after * 120 + outs + safe * 10;
    if (score > bestScore) {
      bestScore = score;
      best = kind;
    }
  }
  return best;
}
