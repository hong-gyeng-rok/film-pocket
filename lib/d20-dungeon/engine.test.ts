import assert from "node:assert/strict";
import test from "node:test";
import {
  ALL_ENDINGS,
  applyBoost,
  canAffordChoice,
  chooseOption,
  confirmRoll,
  createRun,
  estimateSuccessChance,
  EVENTS,
  getBoostPower,
  getCheckModifiers,
  getEffectiveDc,
  getEvent,
  nextFloor,
  pickRelic,
  RELICS,
} from "./engine";

test("content JSON meets minimum counts, endings, and schema integrity", () => {
  assert.ok(EVENTS.length >= 16, `expected >= 16 events, got ${EVENTS.length}`);
  assert.ok(RELICS.length >= 12, `expected >= 12 relics, got ${RELICS.length}`);
  assert.ok(ALL_ENDINGS.some((item) => item.tone === "HAPPY"), "expected happy endings");
  assert.ok(ALL_ENDINGS.some((item) => item.tone === "BAD"), "expected bad endings");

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
});

test("starting classes have distinct stats, boost stocks, and mage starting relic", () => {
  const warrior = createRun("WARRIOR", 101);
  const rogue = createRun("ROGUE", 101);
  const mage = createRun("MAGE", 101);

  assert.ok(warrior.maxHp > rogue.maxHp && warrior.stats.STR > rogue.stats.STR);
  assert.ok(rogue.stats.DEX > warrior.stats.DEX && rogue.boosts > warrior.boosts);
  assert.ok(mage.stats.INT > warrior.stats.INT && mage.relics.length === 1);
});

test("boost can be applied at most once per dice roll (pre-roll or post-roll)", () => {
  let run = createRun("ROGUE", 7);
  run.currentEventId = "goblin_ambush";
  const smash = getEvent("goblin_ambush").choices[0]; // STR DC 11

  // Case 1: post-roll boost applies once, second boost call is ignored
  run = chooseOption(run, smash.id, false);
  assert.equal(run.phase, "rolled");
  run.roll = {
    ...run.roll!,
    rawDie: 8,
    effectiveDie: 8,
    statMod: 1,
    relicMod: 0,
    boostApplied: 0,
    boostUsed: false,
    total: 9,
    isCrit: false,
    isFumble: false,
    success: false,
  };

  const once = applyBoost(run);
  assert.equal(once.boosts, run.boosts - 1);
  assert.equal(once.roll?.boostUsed, true);
  assert.equal(once.roll?.total, 12);
  assert.equal(once.roll?.success, true);

  const twice = applyBoost(once);
  assert.equal(twice.boosts, once.boosts);
  assert.equal(twice.roll?.total, 12);

  // Case 2: pre-roll boost also consumes the single boost slot for that roll
  const pre = chooseOption(createRun("ROGUE", 9), getEvent(createRun("ROGUE", 9).currentEventId).choices[0].id, true);
  if (pre.phase === "rolled") {
    assert.equal(pre.roll?.boostUsed, true);
    const blocked = applyBoost(pre);
    assert.equal(blocked.boosts, pre.boosts);
  }
});

test("relics modify checks, boost power, damage reduction, and endless DC scaling", () => {
  const run = createRun("WARRIOR", 55);
  run.gold = 80;
  run.relics = ["iron_gauntlet", "merchant_scale", "giant_slayer", "focus_prism", "loaded_die", "stone_charm"];

  const mods = getCheckModifiers(run, "STR", 15);
  assert.equal(mods.totalMod, 10);
  assert.equal(mods.rollFloor, 5);
  assert.equal(getBoostPower(run), 5);

  const bossReturn = getEvent("boss_icosahedron").choices[0]; // STR DC 15
  assert.equal(getEffectiveDc(12, bossReturn), 15);
  assert.equal(getEffectiveDc(13, bossReturn), 16);
  assert.equal(getEffectiveDc(24, bossReturn), 17);

  run.floor = 12;
  // floor 5 + totalMod 10 = 15 >= DC 15 -> 100% success!
  assert.equal(estimateSuccessChance(run, bossReturn), 100);

  // Stone charm reduces HP loss by 2 (min 1)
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
  assert.equal(failed.hp, run.hp - 2); // -4 reduced by 2 = -2
});

test("endless floors continue past 12F, refill boosts every 4 floors, and trigger Happy/Bad endings or death", () => {
  // 1) Continue past Floor 12 infinitely when choosing non-ending route
  const run = createRun("WARRIOR", 99);
  run.floor = 12;
  run.currentEventId = "boss_icosahedron";
  const delve = chooseOption(run, "boss_delve"); // non-ending continue route (relicDrop: true)
  delve.roll = {
    ...delve.roll!,
    rawDie: 18,
    effectiveDie: 18,
    total: 22,
    isCrit: false,
    isFumble: false,
    success: true,
  };
  const dropPhase = confirmRoll(delve);
  assert.equal(dropPhase.phase, "relic-pick");
  const picked = pickRelic(dropPhase, dropPhase.pendingRelicChoices[0]);
  assert.equal(picked.phase, "resolved");

  const boostsBefore13 = picked.boosts;
  const floor13 = nextFloor(picked);
  assert.equal(floor13.floor, 13);
  assert.equal(floor13.phase, "encounter");
  // Entering floor 13: (13 - 1) % 4 === 0 -> automatic +1 boost refill
  assert.ok(floor13.boosts >= boostsBefore13 + 1);

  // 2) Happy ending triggers ending phase with tone HAPPY
  const happyRun = createRun("WARRIOR", 42);
  happyRun.floor = 12;
  happyRun.currentEventId = "boss_icosahedron";
  const happyRoll = chooseOption(happyRun, "boss_return");
  happyRoll.roll = {
    ...happyRoll.roll!,
    rawDie: 20,
    effectiveDie: 20,
    total: 24,
    isCrit: true,
    isFumble: false,
    success: true,
  };
  const happyEnd = confirmRoll(happyRoll);
  assert.equal(happyEnd.phase, "ending");
  assert.equal(happyEnd.ending?.tone, "HAPPY");
  assert.equal(happyEnd.ending?.id, "happy_dawn");

  // 3) Bad ending triggers ending phase with tone BAD
  const badRun = createRun("MAGE", 42);
  badRun.floor = 6;
  badRun.currentEventId = "golden_contract";
  const badRoll = chooseOption(badRun, "read_fine_print");
  badRoll.roll = {
    ...badRoll.roll!,
    rawDie: 2,
    effectiveDie: 2,
    total: 6,
    isCrit: false,
    isFumble: false,
    success: false,
  };
  const badEnd = confirmRoll(badRoll);
  assert.equal(badEnd.phase, "ending");
  assert.equal(badEnd.ending?.tone, "BAD");
  assert.equal(badEnd.ending?.id, "bad_debt");

  // 4) Unaffordable NONE choice blocked, and HP 0 ends with gameover
  badRun.gold = 5;
  assert.equal(canAffordChoice(badRun, getEvent("wandering_peddler").choices[0]), false);

  const doom = createRun("WARRIOR", 12);
  doom.hp = 2;
  doom.currentEventId = "goblin_ambush";
  const doomRoll = chooseOption(doom, "smash");
  doomRoll.roll = {
    ...doomRoll.roll!,
    rawDie: 2,
    effectiveDie: 2,
    total: 6,
    isCrit: false,
    isFumble: false,
    success: false,
  };
  const dead = confirmRoll(doomRoll);
  assert.equal(dead.phase, "gameover");
  assert.equal(dead.hp, 0);
});
