import assert from "node:assert/strict";
import test from "node:test";
import { attackChain, attackValue, type OneCard } from "./engine";

function card(r: number, s: number, joker = false): OneCard {
  return { r, s: s as OneCard["s"], joker };
}

test("attack cards stack, and an equal or higher card can defend", () => {
  assert.equal(attackValue(card(2, 1)), 2);
  assert.equal(attackValue(card(14, 1)), 3);
  assert.equal(attackValue(card(14, 0)), 5);
  assert.equal(attackValue(card(15, 0, true)), 7);
  const stacked = attackChain([
    { value: 2, mode: "stack" },
    { value: 2, mode: "stack" },
    { value: 3, mode: "stack" },
  ]);
  assert.equal(stacked.pending, 7);
  const defended = attackChain([
    { value: 2, mode: "stack" },
    { value: 5, mode: "defend" },
    { value: 7, mode: "stack" },
  ]);
  assert.deepEqual(defended.steps, ["stack", "defend", "stack"]);
  assert.equal(defended.pending, 7);
  const blocked = attackChain([
    { value: 5, mode: "stack" },
    { value: 7, mode: "defend" },
  ]);
  assert.equal(blocked.pending, 0);
  const tooSmall = attackChain([
    { value: 7, mode: "stack" },
    { value: 2, mode: "defend" },
  ]);
  assert.equal(tooSmall.pending, 9);
});
