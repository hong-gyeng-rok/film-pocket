import assert from "node:assert/strict";
import test from "node:test";
import { HWATU } from "./cards";
import { resolveCapture } from "./engine";
import { payment, scoreCaptures } from "./score";

function ids(month: number) {
  return HWATU.filter((card) => card.month === month).map((card) => card.id);
}

function byAnimal(name: string) {
  const card = HWATU.find((item) => item.animal === name);
  if (!card) throw new Error(name);
  return card.id;
}

function byBright(name: string) {
  const card = HWATU.find((item) => item.bright === name);
  if (!card) throw new Error(name);
  return card.id;
}

test("brights, godori, ribbons, pi, and the rain bright", () => {
  const three = scoreCaptures([
    HWATU[byBright("crane")],
    HWATU[byBright("curtain")],
    HWATU[byBright("moon")],
  ]);
  assert.equal(three.bright, 3);
  const rain = scoreCaptures([
    HWATU[byBright("crane")],
    HWATU[byBright("curtain")],
    HWATU[byBright("rain")],
  ]);
  assert.equal(rain.bright, 2);
  const five = scoreCaptures(HWATU.filter((card) => card.kind === "bright"));
  assert.equal(five.bright, 15);
  const godori = scoreCaptures([
    HWATU[byAnimal("warbler")],
    HWATU[byAnimal("cuckoo")],
    HWATU[byAnimal("geese")],
  ]);
  assert.equal(godori.godori, true);
  assert.equal(godori.animal, 5);
  const ribbons = scoreCaptures(HWATU.filter((card) => card.ribbon === "hong"));
  assert.equal(ribbons.hong, true);
  assert.equal(ribbons.ribbon, 3);
  const pi = scoreCaptures(HWATU.filter((card) => card.kind === "junk").slice(0, 8), 2);
  assert.equal(pi.piCount, 10);
  assert.equal(pi.pi, 1);
});

test("go multipliers and bak penalties stack", () => {
  const plain = payment({
    base: 3, winnerGos: 1, winnerShakes: 0, winnerPiPoints: 0, winnerBrightPoints: 3, winnerAnimalPoints: 0,
    loserPi: 10, loserBrights: 1, loserAnimals: 2, loserGos: 0,
  });
  assert.equal(plain.total, 6);
  const stacked = payment({
    base: 3, winnerGos: 2, winnerShakes: 1, winnerPiPoints: 1, winnerBrightPoints: 3, winnerAnimalPoints: 1,
    loserPi: 4, loserBrights: 0, loserAnimals: 0, loserGos: 1,
  });
  assert.equal(stacked.piBak, true);
  assert.equal(stacked.brightBak, true);
  assert.equal(stacked.animalBak, true);
  assert.equal(stacked.goBak, 2);
  assert.equal(stacked.total, 3 * 4 * 2 * 2 * 2 * 2 * 2);
});

test("jjok, ppuk, ttadak, and a sweep", () => {
  const month = ids(1);
  const jjok = resolveCapture([], month[2], month[3], null);
  assert.ok(jjok.events.includes("jjok"));
  assert.equal(jjok.captured.length, 2);
  const ppuk = resolveCapture([month[0]], month[1], month[2], null);
  assert.ok(ppuk.events.includes("ppuk"));
  assert.equal(ppuk.captured.length, 0);
  assert.equal(ppuk.field.length, 3);
  const ttadak = resolveCapture([month[0], month[1]], month[2], month[3], month[0]);
  assert.ok(ttadak.events.includes("ttadak"));
  assert.equal(ttadak.captured.length, 4);
  const sweep = resolveCapture([month[0], month[1], month[2]], month[3], null, null);
  assert.ok(sweep.events.includes("sweep"));
  assert.ok(sweep.events.includes("clear"));
});
