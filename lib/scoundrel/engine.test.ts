import assert from "node:assert/strict";
import test from "node:test";
import { avoidRoom, createRun, makeScoundrelDeck, playCard, weaponAllows, type RunState } from "./engine";
import type { Card } from "../poker/engine";

test("the deck is 44 cards without red aces or red faces", () => {
  const deck = makeScoundrelDeck(3).items;
  assert.equal(deck.length, 44);
  assert.equal(deck.some((card) => (card.s === 1 || card.s === 2) && (card.r === 14 || card.r >= 11)), false);
  assert.equal(deck.filter((card) => card.s === 0 || card.s === 3).length, 26);
});

function room(cards: Card[], extra: Partial<RunState> = {}): RunState {
  return {
    hp: 20, maxHp: 20, deck: [], room: cards, weapon: null, lastKill: null, bare: false,
    canAvoid: true, potionUsed: false, played: 0, slain: 0, phase: "play", message: "",
    ...extra,
  };
}

test("weapons only continue down the chain and bare hands take full damage", () => {
  const armed = room([{ r: 9, s: 0 }, { r: 6, s: 3 }, { r: 10, s: 0 }], { weapon: { r: 8, s: 2 }, lastKill: 9 });
  assert.equal(weaponAllows(armed, 9), false);
  assert.equal(weaponAllows(armed, 8), true);
  assert.equal(weaponAllows(armed, 6), true);
  const bare = playCard(armed, 0, "bare");
  assert.equal(bare.hp, 11);
  assert.equal(bare.lastKill, 9);
  const blocked = playCard(armed, 2, "weapon");
  assert.equal(blocked, armed);
  const struck = playCard(armed, 1, "weapon");
  assert.equal(struck.hp, 20);
  assert.equal(struck.lastKill, 6);
});

test("a room can be avoided only once in a row and only one potion heals", () => {
  const start = createRun(11);
  const skipped = avoidRoom(start);
  assert.equal(skipped.canAvoid, false);
  assert.equal(avoidRoom(skipped), skipped);
  const healing = room([{ r: 5, s: 1 }, { r: 4, s: 1 }], { hp: 10 });
  const drank = playCard(healing, 0);
  assert.equal(drank.hp, 15);
  const wasted = playCard(drank, 0);
  assert.equal(wasted.hp, 15);
  assert.equal(wasted.potionUsed, true);
});
