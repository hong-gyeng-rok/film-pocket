import assert from "node:assert/strict";
import test from "node:test";
import {
  ABILITIES,
  abilityMod,
  ALL_ENDINGS,
  applyLevelUp,
  canAffordChoice,
  castCureWounds,
  chooseOption,
  CLASSES,
  createRun,
  estimateSuccessChance,
  EVENTS,
  getAvailableChoices,
  getBoostPower,
  getCheckModifiers,
  getEffectiveDc,
  getEvent,
  getRollMode,
  nextFloor,
  pickRelic,
  proficiencyBonus,
  RELICS,
  takeShortRest,
  toggleFocusAdvantage,
} from "./engine";

test("D&D 5e content JSON meets schema, 6 abilities, 10 endings, and no ending spoilers in labels", () => {
  assert.ok(EVENTS.length >= 20, `expected >= 20 events, got ${EVENTS.length}`);
  assert.ok(RELICS.length >= 20, `expected >= 20 relics, got ${RELICS.length}`);
  assert.equal(CLASSES.length, 7, "expected 7 D&D 5e classes");
  assert.ok(ALL_ENDINGS.filter((item) => item.tone === "HAPPY").length >= 4);
  assert.ok(ALL_ENDINGS.filter((item) => item.tone === "BAD").length >= 4);

  const validStats = new Set([...ABILITIES, "NONE"]);
  const eventIds = new Set<string>();
  for (const ev of EVENTS) {
    assert.ok(!eventIds.has(ev.id), `duplicate event id ${ev.id}`);
    eventIds.add(ev.id);
    assert.ok(ev.choices.length >= 3 && ev.choices.length <= 4, `${ev.id} must have 3..4 choices`);
    for (const choice of ev.choices) {
      assert.ok(validStats.has(choice.stat), `invalid stat ${choice.stat} in ${ev.id}`);
      if (choice.stat === "NONE") assert.equal(choice.dc, 0);
      else assert.ok(choice.dc >= 8 && choice.dc <= 18);
      assert.ok(choice.onSuccess.log.length > 0);
      assert.ok(choice.onFailure.log.length > 0);
      assert.doesNotMatch(choice.label, /엔딩|해피|배드/, `choice label should not spoil endings: ${choice.label}`);
    }
  }
});

test("D&D 5e ability modifiers, proficiency progression, and 7 class identities work faithfully", () => {
  assert.equal(abilityMod(8), -1);
  assert.equal(abilityMod(10), 0);
  assert.equal(abilityMod(14), 2);
  assert.equal(abilityMod(16), 3);
  assert.equal(proficiencyBonus(1), 2);
  assert.equal(proficiencyBonus(5), 3);
  assert.equal(proficiencyBonus(9), 4);

  const fighter = createRun("WARRIOR", 101);
  const rogue = createRun("ROGUE", 101);
  const wizard = createRun("MAGE", 101);
  const cleric = createRun("CLERIC", 101);
  const paladin = createRun("PALADIN", 101);
  const bard = createRun("BARD", 101);

  assert.equal(wizard.relics.length, 1);
  assert.equal(getBoostPower(cleric), 4); // Base 3 + Cleric Bless +1
  // Rogue Expertise on DEX: mod(+3) + prof(+2) + expertise(+1) = +6
  assert.equal(getCheckModifiers(rogue, "DEX", 12, "check").totalMod, 6);
  // Paladin Aura of Protection: +2 on all saving throws
  assert.equal(getCheckModifiers(paladin, "WIS", 12, "save").classMod, 2);
  // Bard Jack of All Trades: half proficiency (+1) on non-proficient STR
  assert.equal(getCheckModifiers(bard, "STR", 12, "check").proficiencyBonus, 1);
  // Fighter combat bonus +1
  assert.equal(getCheckModifiers(fighter, "STR", 12, "combat").classMod, 1);
});

test("Advantage, Disadvantage, cancellation, and focus slot consumption obey D&D 5e rules", () => {
  const base = createRun("MAGE", 11);
  base.currentEventId = "goblin_ambush"; // tags: combat, wild (not arcane)
  const ev = getEvent("goblin_ambush");
  const smash = ev.choices[0];

  assert.equal(getRollMode(base, ev, smash), "normal");
  const armed = toggleFocusAdvantage(base);
  assert.equal(armed.focusArmed, true);
  assert.equal(getRollMode(armed, ev, smash), "advantage");
  assert.ok(estimateSuccessChance(armed, ev, smash) > estimateSuccessChance(base, ev, smash));

  // Advantage + Disadvantage (poisoned) cancel out to normal
  const canceled = { ...armed, conditions: ["poisoned" as const] };
  assert.equal(getRollMode(canceled, ev, smash), "normal");

  // Rolling with Advantage takes max of 2d20 and consumes 1 slot
  const rolled = chooseOption(armed, "smash", [4, 16]);
  assert.equal(rolled.slots, armed.slots - 1);
  assert.equal(rolled.focusArmed, false);
  assert.equal(rolled.lastResult?.roll?.mode, "advantage");
  assert.equal(rolled.lastResult?.roll?.rawDie, 16);
  assert.equal(rolled.lastResult?.success, true);
});

test("auto-boost triggers at most once per roll when it flips a miss, and never wastes tokens", () => {
  const base = createRun("ROGUE", 7);
  base.currentEventId = "goblin_ambush"; // smash: STR DC 12, ROGUE STR 10 (+0, not prof)

  // Near-miss: die 10 + 0 = 10 vs DC 12 -> auto-boost (+3) flips to 13
  const saved = chooseOption(base, "smash", 10);
  assert.equal(saved.boosts, base.boosts - 1);
  assert.equal(saved.lastResult?.success, true);
  assert.equal(saved.lastResult?.roll?.boostUsed, true);
  assert.equal(saved.lastResult?.roll?.total, 13);

  // Natural success: die 14 -> no boost spent
  const natural = chooseOption(base, "smash", 14);
  assert.equal(natural.boosts, base.boosts);
  assert.equal(natural.lastResult?.roll?.boostUsed, false);

  // Deep miss: die 4 + 3 = 7 < 12 -> no boost wasted
  const hopeless = chooseOption(base, "smash", 4);
  assert.equal(hopeless.boosts, base.boosts);
  assert.equal(hopeless.lastResult?.success, false);

  // Natural 1 fumble -> no boost spent
  const fumble = chooseOption(base, "smash", 1);
  assert.equal(fumble.boosts, base.boosts);
  assert.equal(fumble.lastResult?.isFumble, true);
});

test("short rest, cure wounds, class-exclusive choices, level-up ASI, and death saves work properly", () => {
  // Class-exclusive choice visibility
  const cleric = createRun("CLERIC", 21);
  const fighter = createRun("WARRIOR", 21);
  const skel = getEvent("armored_skeleton");
  assert.ok(getAvailableChoices(cleric, skel).some((c) => c.id === "turn_undead"));
  assert.ok(!getAvailableChoices(fighter, skel).some((c) => c.id === "turn_undead"));

  // Short rest heals HP, recovers slot, clears exhausted
  cleric.hp = 14;
  cleric.slots = 1;
  cleric.conditions = ["exhausted"];
  const rested = takeShortRest(cleric);
  assert.equal(rested.hitDice, cleric.hitDice - 1);
  assert.ok(rested.hp > 14);
  assert.equal(rested.slots, 2);
  assert.ok(!rested.conditions.includes("exhausted"));

  // Cure Wounds heals & cures poison
  rested.hp = 15;
  rested.conditions = ["poisoned"];
  const healed = castCureWounds(rested);
  assert.equal(healed.slots, rested.slots - 1);
  assert.ok(healed.hp > 15);
  assert.ok(!healed.conditions.includes("poisoned"));

  // Level-up ASI raises stat & level
  const lvlReady = createRun("WARRIOR", 33);
  lvlReady.xp = lvlReady.nextLevelXp - 10;
  lvlReady.currentEventId = "goblin_ambush";
  const triggered = chooseOption(lvlReady, "smash", 18);
  assert.equal(triggered.phase, "level-up");
  const leveled = applyLevelUp(triggered, "STR");
  assert.equal(leveled.level, 2);
  assert.equal(leveled.scores.STR, 18);
  assert.equal(leveled.phase, "resolved");

  // Death Saving Throw rescues on >= 10, dies on < 10
  const brink = createRun("MAGE", 44);
  brink.hp = 2;
  brink.currentEventId = "goblin_ambush";
  const rescued = chooseOption(brink, "smash", 2, 14);
  assert.equal(rescued.phase, "resolved");
  assert.equal(rescued.hp, 1);
  assert.equal(rescued.deathSavesLeft, brink.deathSavesLeft - 1);
  assert.equal(rescued.lastResult?.deathSave?.saved, true);

  const dead = chooseOption(brink, "smash", 2, 5);
  assert.equal(dead.phase, "gameover");
  assert.equal(dead.hp, 0);
  assert.equal(dead.lastResult?.deathSave?.saved, false);
});

test("endless floors continue past 12F, DC scales gently, and Happy/Bad endings trigger", () => {
  const run = createRun("WARRIOR", 99);
  run.floor = 12;
  run.currentEventId = "boss_icosahedron";
  const bossChoice = getEvent("boss_icosahedron").choices[0];
  assert.equal(getEffectiveDc(12, bossChoice), 15);
  assert.equal(getEffectiveDc(13, bossChoice), 16);

  const dropPhase = chooseOption(run, "boss_delve", 18);
  assert.equal(dropPhase.phase, "relic-pick");
  const picked = pickRelic(dropPhase, dropPhase.pendingRelicChoices[0]);
  const resolved = picked.phase === "level-up" ? applyLevelUp(picked, "STR") : picked;
  const floor13 = nextFloor(resolved);
  assert.equal(floor13.floor, 13);
  assert.equal(floor13.phase, "encounter");

  const happyRun = createRun("WARRIOR", 42);
  happyRun.floor = 12;
  happyRun.currentEventId = "boss_icosahedron";
  const happyEnd = chooseOption(happyRun, "boss_return", 20);
  assert.equal(happyEnd.phase, "ending");
  assert.equal(happyEnd.ending?.tone, "HAPPY");

  const badRun = createRun("MAGE", 42);
  badRun.floor = 6;
  badRun.currentEventId = "golden_contract";
  const badEnd = chooseOption(badRun, "read_fine_print", 2);
  assert.equal(badEnd.phase, "ending");
  assert.equal(badEnd.ending?.tone, "BAD");

  badRun.gold = 5;
  assert.equal(canAffordChoice(badRun, getEvent("wandering_peddler").choices[0]), false);
});
