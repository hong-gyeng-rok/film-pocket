import assert from "node:assert/strict";
import test from "node:test";
import {
  applyBoost,
  canAffordChoice,
  chooseOption,
  confirmRoll,
  createRun,
  estimateSuccessChance,
  EVENTS,
  getBoostPower,
  getCheckModifiers,
  getEvent,
  MAX_FLOOR,
  nextFloor,
  pickRelic,
  RELICS,
  rerollCheck,
} from "./engine";

test("content JSON meets minimum counts and schema integrity", () => {
  assert.ok(EVENTS.length >= 16, `expected >= 16 events, got ${EVENTS.length}`);
  assert.ok(RELICS.length >= 12, `expected >= 12 relics, got ${RELICS.length}`);
  const bosses = EVENTS.filter((ev) => ev.isBoss);
  assert.ok(bosses.length >= 1, "expected at least one boss encounter");

  const eventIds = new Set<string>();
  for (const ev of EVENTS) {
    assert.ok(!eventIds.has(ev.id), `duplicate event id ${ev.id}`);
    eventIds.add(ev.id);
    assert.equal(ev.choices.length, 3, `${ev.id} must have 3 choices`);
    for (const choice of ev.choices) {
      assert.ok(["STR", "DEX", "INT", "NONE"].includes(choice.stat));
      if (choice.stat === "NONE") assert.equal(choice.dc, 0);
      else assert.ok(choice.dc >= 8 && choice.dc <= 18);
      assert.ok(choice.onSuccess.log.length > 0);
      assert.ok(choice.onFailure.log.length > 0);
    }
  }

  const relicIds = new Set<string>();
  for (const relic of RELICS) {
    assert.ok(!relicIds.has(relic.id), `duplicate relic id ${relic.id}`);
    relicIds.add(relic.id);
    assert.ok(relic.name.length > 0 && relic.description.length > 0 && relic.effectType.length > 0);
  }
});

test("starting classes have distinct stats, tokens, and mage starting relic", () => {
  const warrior = createRun("WARRIOR", 101);
  const rogue = createRun("ROGUE", 101);
  const mage = createRun("MAGE", 101);

  assert.equal(warrior.eventQueue.length, MAX_FLOOR);
  assert.equal(getEvent(warrior.eventQueue[MAX_FLOOR - 1]).isBoss, true);
  assert.ok(warrior.maxHp > rogue.maxHp && warrior.stats.STR > rogue.stats.STR);
  assert.ok(rogue.stats.DEX > warrior.stats.DEX && rogue.rerolls > warrior.rerolls && rogue.boosts > warrior.boosts);
  assert.ok(mage.stats.INT > warrior.stats.INT && mage.relics.length === 1);
});

test("post-roll boost and reroll interventions flip outcomes accurately", () => {
  let run = createRun("ROGUE", 7);
  run.currentEventId = "goblin_ambush";
  const smash = getEvent("goblin_ambush").choices[0]; // STR DC 11, ROGUE STR +1

  // Force a controlled rolled state just below DC (raw 8 + STR 1 = 9 vs DC 11)
  run = chooseOption(run, smash.id);
  assert.equal(run.phase, "rolled");
  assert.ok(run.roll);

  run.roll = {
    ...run.roll,
    rawDie: 8,
    effectiveDie: 8,
    statMod: 1,
    relicMod: 0,
    boostApplied: 0,
    boostCount: 0,
    total: 9,
    isCrit: false,
    isFumble: false,
    success: false,
  };

  const boosted = applyBoost(run);
  assert.equal(boosted.boosts, run.boosts - 1);
  assert.equal(boosted.roll?.total, 12);
  assert.equal(boosted.roll?.success, true);

  const rerolled = rerollCheck(run);
  assert.equal(rerolled.rerolls, run.rerolls - 1);
  assert.equal(rerolled.roll?.rerollUsed, 1);

  const confirmed = confirmRoll(boosted);
  assert.equal(confirmed.phase, "resolved");
  assert.equal(confirmed.lastResult?.success, true);
  assert.equal(confirmed.gold, run.gold + 20);
});

test("relics modify checks, boost power, damage reduction, and success probability", () => {
  const run = createRun("WARRIOR", 55);
  run.gold = 80;
  run.relics = ["iron_gauntlet", "merchant_scale", "giant_slayer", "focus_prism", "loaded_die", "stone_charm"];

  const mods = getCheckModifiers(run, "STR", 15);
  // STR +4 + gauntlet +2 + merchant_scale (80/40 = +2) + giant_slayer (+2) = +10 total
  assert.equal(mods.statMod, 4);
  assert.equal(mods.relicMod, 6);
  assert.equal(mods.totalMod, 10);
  assert.equal(mods.rollFloor, 5);
  assert.equal(getBoostPower(run), 5);

  const bossCrush = getEvent("boss_icosahedron").choices[0]; // STR DC 16
  // With rollFloor 5 + totalMod 10 = 15 on faces 1..5 (5 fails), faces 6..20 succeed (15/20 = 75%)
  assert.equal(estimateSuccessChance(run, bossCrush), 75);

  // Failure does not immediately end run if HP > 0, and stone_charm reduces HP loss by 2
  run.currentEventId = "goblin_ambush";
  const rolled = chooseOption(run, "smash");
  rolled.roll = {
    ...rolled.roll!,
    rawDie: 2,
    effectiveDie: 2,
    total: 5,
    isCrit: false,
    isFumble: false,
    success: false,
  };
  const failed = confirmRoll(rolled);
  assert.equal(failed.phase, "resolved");
  assert.equal(failed.hp, run.hp - 3); // -5 reduced by 2 = -3
});

test("failures only end the run at 0 HP; relic drop and 12F boss victory complete cleanly", () => {
  const run = createRun("WARRIOR", 99);
  run.currentEventId = "armored_skeleton"; // shatter has relicDrop: true
  const rolled = chooseOption(run, "shatter");
  rolled.roll = {
    ...rolled.roll!,
    rawDie: 20,
    effectiveDie: 20,
    total: 24,
    isCrit: true,
    isFumble: false,
    success: true,
  };
  const dropPhase = confirmRoll(rolled);
  assert.equal(dropPhase.phase, "relic-pick");
  assert.equal(dropPhase.pendingRelicChoices.length, 3);

  const picked = pickRelic(dropPhase, dropPhase.pendingRelicChoices[0]);
  assert.equal(picked.phase, "resolved");
  assert.equal(picked.relics.length, 1);

  const floor2 = nextFloor(picked);
  assert.equal(floor2.floor, 2);
  assert.equal(floor2.phase, "encounter");

  // Unaffordable NONE gold-cost choice is blocked
  floor2.gold = 5;
  const buyHeal = getEvent("wandering_peddler").choices[0];
  assert.equal(canAffordChoice(floor2, buyHeal), false);

  // 12F boss success triggers victory
  floor2.floor = MAX_FLOOR;
  floor2.currentEventId = "boss_icosahedron";
  const bossRoll = chooseOption(floor2, "boss_crush");
  bossRoll.roll = {
    ...bossRoll.roll!,
    rawDie: 18,
    effectiveDie: 18,
    total: 22,
    isCrit: false,
    isFumble: false,
    success: true,
  };
  const win = confirmRoll(bossRoll);
  assert.equal(win.phase, "victory");
  assert.equal(win.clearedFloors, MAX_FLOOR);

  // Lethal failure triggers gameover
  floor2.hp = 3;
  const lethal = chooseOption(floor2, "boss_crush");
  lethal.roll = {
    ...lethal.roll!,
    rawDie: 2,
    effectiveDie: 2,
    total: 6,
    isCrit: false,
    isFumble: false,
    success: false,
  };
  const dead = confirmRoll(lethal);
  assert.equal(dead.phase, "gameover");
  assert.equal(dead.hp, 0);
});
