import assert from "node:assert/strict";
import test from "node:test";
import {
  ALL_ENDINGS,
  canAffordChoice,
  chooseOption,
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

test("content JSON meets minimum counts, endings, schema integrity, and has no ending hints in choice labels", () => {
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
      assert.doesNotMatch(choice.label, /엔딩|해피|배드/, `choice label should not spoil endings: ${choice.label}`);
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

test("auto-boost triggers at most once per roll when it flips a miss, and never wastes tokens", () => {
  const base = createRun("ROGUE", 7);
  base.currentEventId = "goblin_ambush"; // smash: STR DC 11, ROGUE STR +1

  // 1) Near-miss (die 8 + STR 1 = 9 vs DC 11) -> auto-boost (+3) flips to 12 and consumes exactly 1 boost
  const saved = chooseOption(base, "smash", 8);
  assert.equal(saved.phase, "resolved");
  assert.equal(saved.boosts, base.boosts - 1);
  assert.equal(saved.lastResult?.success, true);
  assert.equal(saved.lastResult?.roll?.boostUsed, true);
  assert.equal(saved.lastResult?.roll?.boostApplied, 3);
  assert.equal(saved.lastResult?.roll?.total, 12);

  // 2) Already succeeds naturally (die 12 + STR 1 = 13 >= 11) -> does NOT consume boost
  const natural = chooseOption(base, "smash", 12);
  assert.equal(natural.boosts, base.boosts);
  assert.equal(natural.lastResult?.success, true);
  assert.equal(natural.lastResult?.roll?.boostUsed, false);

  // 3) Deep miss beyond 1 boost (die 4 + STR 1 = 5; 5 + 3 = 8 < 11) -> does NOT waste boost
  const hopeless = chooseOption(base, "smash", 4);
  assert.equal(hopeless.boosts, base.boosts);
  assert.equal(hopeless.lastResult?.success, false);
  assert.equal(hopeless.lastResult?.roll?.boostUsed, false);

  // 4) Natural 1 fumble -> does NOT spend boost
  const fumble = chooseOption(base, "smash", 1);
  assert.equal(fumble.boosts, base.boosts);
  assert.equal(fumble.lastResult?.success, false);
  assert.equal(fumble.lastResult?.isFumble, true);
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
  assert.equal(estimateSuccessChance(run, bossReturn), 100);

  // Stone charm reduces HP loss by 2 (min 1) when boost cannot save
  const weak = createRun("MAGE", 55);
  weak.relics = ["stone_charm"];
  weak.currentEventId = "goblin_ambush"; // smash STR DC 11, MAGE STR +0, die 2 + 3 < 11
  const failed = chooseOption(weak, "smash", 2);
  assert.equal(failed.phase, "resolved");
  assert.equal(failed.hp, weak.hp - 2); // -4 reduced by 2 = -2
});

test("endless floors continue past 12F, refill boosts every 4 floors, and trigger Happy/Bad endings or death", () => {
  // 1) Continue past Floor 12 infinitely when choosing non-ending route
  const run = createRun("WARRIOR", 99);
  run.floor = 12;
  run.currentEventId = "boss_icosahedron";
  const dropPhase = chooseOption(run, "boss_delve", 18); // non-ending continue route (relicDrop: true)
  assert.equal(dropPhase.phase, "relic-pick");
  const picked = pickRelic(dropPhase, dropPhase.pendingRelicChoices[0]);
  assert.equal(picked.phase, "resolved");

  const boostsBefore13 = picked.boosts;
  const floor13 = nextFloor(picked);
  assert.equal(floor13.floor, 13);
  assert.equal(floor13.phase, "encounter");
  assert.ok(floor13.boosts >= boostsBefore13 + 1);

  // 2) Happy ending triggers ending phase with tone HAPPY
  const happyRun = createRun("WARRIOR", 42);
  happyRun.floor = 12;
  happyRun.currentEventId = "boss_icosahedron";
  const happyEnd = chooseOption(happyRun, "boss_return", 20);
  assert.equal(happyEnd.phase, "ending");
  assert.equal(happyEnd.ending?.tone, "HAPPY");
  assert.equal(happyEnd.ending?.id, "happy_dawn");

  // 3) Bad ending triggers ending phase with tone BAD
  const badRun = createRun("MAGE", 42);
  badRun.floor = 6;
  badRun.currentEventId = "golden_contract";
  const badEnd = chooseOption(badRun, "read_fine_print", 2);
  assert.equal(badEnd.phase, "ending");
  assert.equal(badEnd.ending?.tone, "BAD");
  assert.equal(badEnd.ending?.id, "bad_debt");

  // 4) Unaffordable NONE choice blocked, and HP 0 ends with gameover
  badRun.gold = 5;
  assert.equal(canAffordChoice(badRun, getEvent("wandering_peddler").choices[0]), false);

  const doom = createRun("MAGE", 12);
  doom.hp = 2;
  doom.currentEventId = "goblin_ambush";
  const dead = chooseOption(doom, "smash", 2);
  assert.equal(dead.phase, "gameover");
  assert.equal(dead.hp, 0);
});
