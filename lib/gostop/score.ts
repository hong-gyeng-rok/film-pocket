/** Go-Stop scoring, go multipliers, and 박 penalties. */

import { HWATU, type Animal, type Hwatu } from "./cards";

export type ScorePart = {
  bright: number;
  animal: number;
  ribbon: number;
  pi: number;
  total: number;
  piCount: number;
  brightCount: number;
  animalCount: number;
  gukjinAsPi: boolean;
  godori: boolean;
  hong: boolean;
  cheong: boolean;
  cho: boolean;
};

const GODORI = ["warbler", "cuckoo", "geese"] as const;
const GODORI_SET = new Set<Animal>(GODORI);

export function cardsOf(ids: number[]) {
  return ids.map((id) => HWATU[id]).filter(Boolean);
}

export function scoreCaptures(cards: Hwatu[], bonusPi = 0, bonusPoints = 0): ScorePart {
  const withPi = scoreOnce(cards, true, bonusPi, bonusPoints);
  const asAnimal = scoreOnce(cards, false, bonusPi, bonusPoints);
  return withPi.total >= asAnimal.total ? withPi : asAnimal;
}

function scoreOnce(cards: Hwatu[], gukjinAsPi: boolean, bonusPi: number, bonusPoints: number): ScorePart {
  const usable = cards.filter((card) => !(gukjinAsPi && card.animal === "sake"));
  const brights = usable.filter((card) => card.kind === "bright");
  const rain = brights.some((card) => card.bright === "rain");
  let bright = 0;
  if (brights.length >= 5) bright = 15;
  else if (brights.length === 4) bright = 4;
  else if (brights.length === 3) bright = rain ? 2 : 3;
  const animals = usable.filter((card) => card.kind === "animal");
  const names = new Set(animals.map((card) => card.animal));
  const godori = [...GODORI_SET].every((name) => names.has(name));
  const animal = Math.max(0, animals.length - 4) + (godori ? 5 : 0);
  const ribbons = usable.filter((card) => card.kind === "ribbon");
  const hong = ribbons.filter((card) => card.ribbon === "hong").length >= 3;
  const cheong = ribbons.filter((card) => card.ribbon === "cheong").length >= 3;
  const cho = ribbons.filter((card) => card.ribbon === "cho").length >= 3;
  const ribbon = Math.max(0, ribbons.length - 4) + (hong ? 3 : 0) + (cheong ? 3 : 0) + (cho ? 3 : 0);
  let piCount = bonusPi;
  for (const card of cards) {
    if (gukjinAsPi && card.animal === "sake") piCount += 2;
    else if (card.kind === "junk") piCount += 1;
    else if (card.kind === "double") piCount += 2;
  }
  const pi = Math.max(0, piCount - 9);
  return {
    bright,
    animal,
    ribbon,
    pi,
    total: bright + animal + ribbon + pi + bonusPoints,
    piCount,
    brightCount: cards.filter((card) => card.kind === "bright").length,
    animalCount: gukjinAsPi ? animals.length : animals.length,
    gukjinAsPi,
    godori,
    hong,
    cheong,
    cho,
  };
}

/** Winner base points, doubled once per go, then each 박 that applies. */
export function payment(input: {
  base: number;
  winnerGos: number;
  winnerShakes: number;
  winnerPiPoints: number;
  winnerBrightPoints: number;
  winnerAnimalPoints: number;
  loserPi: number;
  loserBrights: number;
  loserAnimals: number;
  loserGos: number;
}) {
  if (input.base <= 0) return { total: 0, piBak: false, brightBak: false, animalBak: false, goBak: 1, shake: 1 };
  let total = input.base * 2 ** input.winnerGos * 2 ** input.winnerShakes;
  const piBak = input.winnerPiPoints > 0 && input.loserPi <= 5;
  const brightBak = input.winnerBrightPoints > 0 && input.loserBrights === 0;
  const animalBak = input.winnerAnimalPoints > 0 && input.loserAnimals === 0;
  const goBak = 2 ** Math.max(0, input.loserGos);
  if (piBak) total *= 2;
  if (brightBak) total *= 2;
  if (animalBak) total *= 2;
  total *= goBak;
  return { total, piBak, brightBak, animalBak, goBak, shake: 2 ** input.winnerShakes };
}

export type CaptureFacts = {
  score: ScorePart;
  brightIds: number[];
  hong: number;
  cheong: number;
  cho: number;
  godoriIds: number[];
  godoriHave: number;
  doubles: number;
};

export function captureFacts(cards: Hwatu[], bonusPi = 0, bonusPoints = 0): CaptureFacts {
  const score = scoreCaptures(cards, bonusPi, bonusPoints);
  return {
    score,
    brightIds: cards.filter((card) => card.kind === "bright").map((card) => card.id),
    hong: cards.filter((card) => card.ribbon === "hong").length,
    cheong: cards.filter((card) => card.ribbon === "cheong").length,
    cho: cards.filter((card) => card.ribbon === "cho").length,
    godoriIds: cards.filter((card) => card.animal && GODORI_SET.has(card.animal)).map((card) => card.id),
    godoriHave: GODORI.filter((name) => cards.some((card) => card.animal === name)).length,
    doubles: cards.filter((card) => card.kind === "double").length,
  };
}

export type StopSeat = {
  name: string;
  cards: Hwatu[];
  bonusPi: number;
  bonusPoints: number;
  gos: number;
  shakes: number;
};

/** What the human sees when choosing 고 or 스톱. */
export function stopOutlook(mine: StopSeat, others: StopSeat[]) {
  const my = captureFacts(mine.cards, mine.bonusPi, mine.bonusPoints);
  let payout = 0;
  const rows = others.map((other) => {
    const facts = captureFacts(other.cards, other.bonusPi, other.bonusPoints);
    const settled = payment({
      base: my.score.total,
      winnerGos: mine.gos,
      winnerShakes: mine.shakes,
      winnerPiPoints: my.score.pi,
      winnerBrightPoints: my.score.bright,
      winnerAnimalPoints: my.score.animal,
      loserPi: facts.score.piCount,
      loserBrights: facts.score.brightCount,
      loserAnimals: facts.score.animalCount,
      loserGos: other.gos,
    });
    payout += settled.total;
    const threat = payment({
      base: facts.score.total,
      winnerGos: other.gos,
      winnerShakes: other.shakes,
      winnerPiPoints: facts.score.pi,
      winnerBrightPoints: facts.score.bright,
      winnerAnimalPoints: facts.score.animal,
      loserPi: my.score.piCount,
      loserBrights: my.score.brightCount,
      loserAnimals: my.score.animalCount,
      loserGos: mine.gos,
    });
    return { name: other.name, total: facts.score.total, facts, shakes: other.shakes, threat };
  });
  const risks: string[] = [];
  for (const row of rows) {
    if (row.total >= 3) risks.push(`${row.name} ${row.total}점`);
    else if (row.facts.score.brightCount >= 2) risks.push(`${row.name} 광 ${row.facts.score.brightCount}장`);
    else if (row.facts.godoriHave >= 2) risks.push(`${row.name} 고도리 ${row.facts.godoriHave}/3`);
    else if (row.facts.hong >= 2) risks.push(`${row.name} 홍단 ${row.facts.hong}/3`);
    else if (row.facts.cheong >= 2) risks.push(`${row.name} 청단 ${row.facts.cheong}/3`);
    else if (row.facts.cho >= 2) risks.push(`${row.name} 초단 ${row.facts.cho}/3`);
    else if (row.facts.score.piCount >= 8) risks.push(`${row.name} 피 ${row.facts.score.piCount}장`);
    const baks = [
      row.threat.piBak ? "피박" : "",
      row.threat.brightBak ? "광박" : "",
      row.threat.animalBak ? "멍박" : "",
    ].filter(Boolean);
    if (baks.length && row.facts.score.total > 0) risks.push(`지면 ${baks.join("·")}`);
  }
  return {
    myTotal: my.score.total,
    payout,
    rows,
    hint: risks.length ? risks.slice(0, 2).join(" · ") : "상대 점수는 아직 낮습니다",
  };
}
