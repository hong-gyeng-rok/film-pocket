import assert from "node:assert/strict";
import test from "node:test";
import { bestHand, compareRanks, type Card, type Suit } from "../poker/engine";
import { applyStud, createStud, discardStud, openStud, studBest } from "./engine";

function c(r: number, s: Suit): Card {
  return { r, s };
}

test("seven stud keeps the best five of seven", () => {
  const seven = [c(14, 0), c(13, 0), c(12, 0), c(11, 0), c(10, 0), c(2, 1), c(3, 2)];
  const weaker = [c(9, 0), c(9, 1), c(9, 2), c(4, 3), c(4, 0), c(2, 2), c(3, 3)];
  assert.equal(studBest(seven.map((card) => ({ ...card, up: true })))[0], 8);
  assert.ok(compareRanks(bestHand(seven), bestHand(weaker)) > 0);
  assert.deepEqual(studBest(seven.map((card) => ({ ...card, up: false }))), bestHand(seven));
});

test("a stud hand deals four, discards one, opens one, then folds", () => {
  const dealt = createStud(1, 7);
  assert.equal(dealt.phase, "discard");
  assert.equal(dealt.seats[0].cards.length, 4);
  assert.equal(dealt.seats[0].stack, 990);
  assert.equal(dealt.peak, 1000);
  const opened = openStud(discardStud(dealt, 0), 0);
  assert.equal(opened.phase, "bet");
  assert.equal(opened.seats[0].cards.length, 3);
  assert.equal(opened.seats[0].cards.filter((card) => card.up).length, 1);
  const folded = applyStud(opened, "die");
  assert.equal(folded.phase, "between");
  assert.equal(folded.seats[0].folded, true);
  assert.ok(folded.seats[1].stack > 1000);
});
