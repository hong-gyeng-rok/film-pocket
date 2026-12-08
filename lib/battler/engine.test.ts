import assert from "node:assert/strict";
import test from "node:test";
import { CHARACTERS, CARDS, EVENTS, POTIONS, RELICS, cardById, cardsFor } from "./content";
import {
  chooseEvent,
  createRun,
  drinkPotion,
  endTurn,
  enterNode,
  playCard,
  reachable,
  rerollShop,
  restPurge,
  restTrain,
  shopUpgrade,
} from "./engine";
import { simulateRun } from "./simulate";

test("battler content has 6 classes, expanded cards/relics/potions, and 3-choice events", () => {
  assert.equal(CHARACTERS.length, 6);
  assert.ok(CARDS.length >= 70, `expected >= 70 cards, got ${CARDS.length}`);
  assert.ok(RELICS.length >= 24, `expected >= 24 relics, got ${RELICS.length}`);
  assert.ok(POTIONS.length >= 12, `expected >= 12 potions, got ${POTIONS.length}`);
  assert.ok(EVENTS.length >= 14, `expected >= 14 events, got ${EVENTS.length}`);
  for (const ev of EVENTS) {
    assert.ok(ev.a.length > 0 && ev.b.length > 0 && ev.c.length > 0);
  }
  for (const cls of CHARACTERS) {
    assert.ok(cardsFor(cls.id).every((c) => !c.token));
  }
});

test("clock class retains cards and carries over unspent energy into next turn", () => {
  let run = createRun("clock", 0, 101);
  run = enterNode(run, reachable(run)[0].id);
  assert.equal(run.phase, "combat");
  assert.ok(run.combat);

  // Put pendulum (retain: true) and strike in hand, leave 2 energy unspent
  run.combat.hand = [
    { uid: 901, id: "pendulum", up: false },
    { uid: 902, id: "strike", up: false },
  ];
  run.combat.energy = 2;
  const after = endTurn(run);
  assert.equal(after.phase, "combat");
  assert.ok(after.combat);
  // Carried over 2 energy + base 3 = 5 energy on next turn!
  assert.equal(after.combat.energy, 5);
  // Pendulum stayed in hand via retain
  assert.ok(after.combat.hand.some((c) => c.uid === 901));
});

test("occult class triggers omen damage and block whenever a card is exhausted", () => {
  let run = createRun("occult", 0, 202);
  run = enterNode(run, reachable(run)[0].id);
  assert.ok(run.combat);
  const enemyBefore = run.combat.enemies[0].hp;
  run.combat.hand = [
    { uid: 910, id: "burnOmen", up: false },
    { uid: 911, id: "wound", up: false },
  ];
  run.combat.energy = 3;
  const after = playCard(run, 0, 0);
  assert.ok(after.combat);
  // Wound should be exhausted, triggering Occult passive (+2 block + 4 dmg to all) + burnOmen (+10 block)
  assert.equal(after.combat.exhaust.some((c) => c.id === "wound"), true);
  assert.equal(after.combat.enemies[0].hp, enemyBefore - 4);
  assert.equal(after.combat.player.block, 12);
});

test("shadow class creates shivs and triggers 3-card combo passive", () => {
  let run = createRun("shadow", 0, 303);
  run = enterNode(run, reachable(run)[0].id);
  assert.ok(run.combat);
  run.combat.enemies[0].hp = 99;
  run.combat.hand = [
    { uid: 920, id: "nightShift", up: false },
  ];
  run.combat.energy = 3;
  run = playCard(run, 0, 0);
  assert.ok(run.combat);
  assert.equal(run.combat.hand.filter((c) => c.id === "shiv").length, 2);

  // Play both 0-cost shivs -> 3rd card triggers Shadow combo (+4 block & +4 nextAtkBonus)
  run = playCard(run, 0, 0);
  run = playCard(run, 0, 0);
  assert.ok(run.combat);
  assert.equal(run.combat.cardsThisTurn, 3);
  assert.equal(run.combat.player.block, 4);
  assert.equal(run.combat.nextAtkBonus, 4);
});

test("rest train/purge, shop upgrade/reroll, 3-choice events, and cleanse/catalyst potions work", () => {
  const run = createRun("photo", 0, 404);
  run.phase = "rest";
  const maxBefore = run.max;
  const trained = restTrain(run);
  assert.equal(trained.max, maxBefore + 5);
  assert.equal(trained.phase, "map");

  const purged = restPurge(run, run.deck[0].uid);
  assert.equal(purged.deck.length, run.deck.length - 1);

  // Shop upgrade & reroll
  const shopRun = createRun("brew", 0, 505);
  shopRun.gold = 300;
  shopRun.phase = "shop";
  shopRun.shop = {
    cards: [{ id: "strike", price: 50 }],
    relics: [],
    potions: [],
    removePrice: 70,
    upgradePrice: 60,
    rerollPrice: 35,
    rerolled: false,
  };
  const upTarget = shopRun.deck.find((c) => !c.up)!;
  const upgraded = shopUpgrade(shopRun, upTarget.uid);
  assert.equal(upgraded.deck.find((c) => c.uid === upTarget.uid)?.up, true);
  const rerolled = rerollShop(upgraded);
  assert.equal(rerolled.shop?.rerolled, true);
  assert.equal(rerolled.shop?.cards.length, 5);

  // 3rd choice on event
  const evRun = createRun("cat", 0, 606);
  evRun.phase = "event";
  evRun.eventId = "lostBag";
  const evAfter = chooseEvent(evRun, 2);
  assert.equal(evAfter.deck.length, evRun.deck.length + 1);
  assert.equal(evAfter.phase, "map");

  // Cleanse + catalyst potions
  let potRun = createRun("photo", 0, 707);
  potRun = enterNode(potRun, reachable(potRun)[0].id);
  assert.ok(potRun.combat);
  potRun.combat.player.weak = 2;
  potRun.combat.player.poison = 3;
  potRun.combat.enemies[0].poison = 5;
  potRun.potions = ["cleanse", "catalystPot", null];
  potRun = drinkPotion(potRun, 0, 0);
  assert.equal(potRun.combat?.player.weak, 0);
  assert.equal(potRun.combat?.player.poison, 0);
  assert.equal(potRun.combat?.player.block, 8);
  potRun = drinkPotion(potRun, 1, 0);
  assert.equal(potRun.combat?.enemies[0].poison, 10);

  // All 6 classes complete simulation cleanly without crashing
  for (const cls of CHARACTERS) {
    const sim = simulateRun(cls.id, 1234, 0);
    assert.ok(sim.phase === "win" || sim.phase === "dead" || sim.floor >= 0);
    assert.ok(sim.steps > 0);
    assert.ok(cardById(cls.deck[0]).name.length > 0);
  }
});
