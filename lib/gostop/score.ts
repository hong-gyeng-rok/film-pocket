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

const GODORI = new Set<Animal>(["warbler", "cuckoo", "geese"]);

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
  const godori = [...GODORI].every((name) => names.has(name));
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
