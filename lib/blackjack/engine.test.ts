import assert from "node:assert/strict";
import test from "node:test";
import type { Card, Suit } from "../poker/engine";
import { dealerHits, handPayout, insurancePayout, isBlackjack, totals } from "./engine";

function c(r: number, s: Suit): Card {
  return { r, s };
}

test("soft and hard totals", () => {
  assert.deepEqual(totals([c(14, 0), c(6, 1)]), { total: 17, soft: true, bust: false });
  assert.deepEqual(totals([c(14, 0), c(6, 1), c(10, 2)]), { total: 17, soft: false, bust: false });
  assert.equal(totals([c(14, 0), c(14, 1), c(9, 2)]).total, 21);
  assert.equal(totals([c(13, 0), c(12, 1)]).total, 20);
  assert.equal(totals([c(10, 0), c(10, 1), c(5, 2)]).bust, true);
  assert.equal(isBlackjack([c(14, 0), c(13, 1)]), true);
  assert.equal(isBlackjack([c(14, 0), c(7, 1), c(3, 2)]), false);
});

test("dealer stands on soft 17 and payouts are 3:2", () => {
  assert.equal(dealerHits([c(14, 0), c(6, 1)]), false);
  assert.equal(dealerHits([c(10, 0), c(6, 1)]), true);
  assert.equal(dealerHits([c(10, 0), c(7, 1)]), false);
  assert.equal(handPayout("blackjack", 100), 150);
  assert.equal(handPayout("win", 100), 100);
  assert.equal(handPayout("push", 100), 0);
  assert.equal(handPayout("lose", 100), -100);
  assert.equal(insurancePayout(50, true), 100);
  assert.equal(insurancePayout(50, false), -50);
  assert.equal(handPayout("lose", 100) + insurancePayout(50, true), 0);
});
