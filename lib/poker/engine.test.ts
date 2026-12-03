import assert from "node:assert/strict";
import test from "node:test";
import {
  awardPots,
  bestHand,
  buildPots,
  compareRanks,
  createMatch,
  heldChips,
  applyAction,
  type Card,
  type Suit,
} from "./engine";

function c(r: number, s: Suit): Card {
  return { r, s };
}

test("hand order, wheel, and kickers", () => {
  const royal = bestHand([c(14, 0), c(13, 0), c(12, 0), c(11, 0), c(10, 0), c(2, 1), c(3, 2)]);
  const steel = bestHand([c(14, 1), c(5, 1), c(4, 1), c(3, 1), c(2, 1)]);
  const quads = bestHand([c(9, 0), c(9, 1), c(9, 2), c(9, 3), c(3, 0), c(2, 1), c(4, 2)]);
  const boat = bestHand([c(8, 0), c(8, 1), c(8, 2), c(4, 0), c(4, 1), c(2, 2), c(3, 3)]);
  const flush = bestHand([c(14, 2), c(9, 2), c(7, 2), c(4, 2), c(2, 2), c(3, 0), c(5, 1)]);
  const straight = bestHand([c(9, 0), c(8, 1), c(7, 2), c(6, 3), c(5, 0), c(2, 1), c(3, 2)]);
  const wheel = bestHand([c(14, 0), c(2, 1), c(3, 2), c(4, 3), c(5, 1), c(9, 2), c(9, 3)]);
  const six = bestHand([c(6, 0), c(5, 1), c(4, 2), c(3, 3), c(2, 0), c(9, 1), c(8, 2)]);
  const trips = bestHand([c(7, 0), c(7, 1), c(7, 2), c(14, 3), c(9, 0), c(3, 1), c(2, 2)]);
  const two = bestHand([c(14, 0), c(14, 1), c(8, 2), c(8, 3), c(4, 0), c(3, 1), c(2, 2)]);
  const aces = bestHand([c(14, 0), c(14, 1), c(13, 2), c(9, 3), c(4, 0), c(3, 1), c(2, 2)]);
  const kings = bestHand([c(13, 0), c(13, 1), c(14, 2), c(9, 3), c(4, 0), c(3, 1), c(2, 2)]);
  assert.ok(compareRanks(royal, steel) > 0);
  assert.ok(compareRanks(steel, quads) > 0);
  assert.ok(compareRanks(quads, boat) > 0);
  assert.ok(compareRanks(boat, flush) > 0);
  assert.ok(compareRanks(flush, straight) > 0);
  assert.ok(compareRanks(straight, trips) > 0);
  assert.ok(compareRanks(trips, two) > 0);
  assert.equal(wheel[0], 4);
  assert.equal(wheel[1], 5);
  assert.ok(compareRanks(six, wheel) > 0);
  assert.ok(compareRanks(aces, kings) > 0);
  assert.equal(compareRanks(aces, bestHand([c(14, 2), c(14, 3), c(13, 0), c(9, 1), c(4, 2)])), 0);
});

test("side pot pays the short all-in only the main pot", () => {
  const committed = [100, 300, 300];
  const folded = [false, false, false];
  const pots = buildPots(committed, folded);
  assert.deepEqual(pots.map((pot) => pot.amount), [300, 400]);
  assert.deepEqual(pots[0].eligible, [0, 1, 2]);
  assert.deepEqual(pots[1].eligible, [1, 2]);
  const ranks = [
    bestHand([c(14, 0), c(14, 1), c(13, 2), c(9, 3), c(4, 0)]),
    bestHand([c(13, 0), c(13, 1), c(12, 2), c(8, 3), c(3, 0)]),
    bestHand([c(2, 0), c(3, 1), c(4, 2), c(5, 3), c(7, 0)]),
  ];
  const won = awardPots(pots, ranks, 2);
  assert.deepEqual(won, [300, 400, 0]);
});

test("tied hands split a pot and the odd chip moves left of the button", () => {
  const pots = buildPots([50, 50, 50], [false, false, true]);
  const same = bestHand([c(14, 0), c(13, 1), c(12, 2), c(11, 3), c(9, 0)]);
  const won = awardPots(pots, [same, same, null], 0);
  assert.equal(won[0] + won[1], 150);
  assert.equal(won[2], 0);
  assert.equal(won[1], 75);
  assert.equal(won[0], 75);
  const odd = awardPots([{ amount: 101, eligible: [0, 1] }], [same, same, null], 0);
  assert.equal(odd[1], 51);
  assert.equal(odd[0], 50);
});

test("a fresh 1000 stack keeps its peak through the blind", () => {
  const table = createMatch(1, "normal", 1);
  const hero = table.seats[0];
  assert.equal(table.phase, "bet");
  assert.ok(hero.stack < 1000);
  assert.equal(heldChips(table.phase, hero.stack, hero.committed), 1000);
  assert.equal(heldChips("showdown", 1140, 80), 1140);
  assert.equal(heldChips("between", 990, 10), 990);
});

test("a dealt hand lets the first live player fold and continues", () => {
  const table = createMatch(1, "normal", 7);
  assert.equal(table.phase, "bet");
  assert.equal(table.seats[0].hole?.length, 2);
  assert.equal(table.toAct, table.button);
  const folded = applyAction(table, { type: "fold" });
  assert.equal(folded.phase, "between");
  assert.equal(folded.seats[1].stack, 1010);
  assert.equal(folded.seats[0].stack, 990);
});
