import { cardById } from "@/lib/battler/content";
import {
  buyCard,
  buyRelic,
  chooseEvent,
  createRun,
  endTurn,
  enterNode,
  incomingDamage,
  leaveShop,
  playCard,
  reachable,
  removeCard,
  restHeal,
  restUpgrade,
  skipRewards,
  takeRewardCard,
  takeRewardRelic,
  takeTreasure,
  drinkPotion,
} from "@/lib/battler/engine";
import type { RunState } from "@/lib/battler/types";

function cardValue(id: string, up: boolean) {
  const def = cardById(id);
  const effects = up ? def.up : def.effects;
  return effects.reduce((sum, effect) => {
    if (effect.op === "damage") return sum + effect.n;
    if (effect.op === "hits") return sum + effect.n * effect.d;
    if (effect.op === "execute") return sum + effect.n * 0.4;
    if (effect.op === "poison") return sum + effect.n * 2;
    if (effect.op === "strength" || effect.op === "powerStr") return sum + effect.n * 6;
    return sum;
  }, def.type === "power" ? 4 : 0);
}

function blockValue(id: string, up: boolean) {
  const effects = up ? cardById(id).up : cardById(id).effects;
  return effects.reduce((sum, effect) => (effect.op === "block" ? sum + effect.n : sum), 0);
}

function actCombat(run: RunState) {
  let guard = 0;
  while (run.phase === "combat" && run.combat && guard < 40) {
    guard += 1;
    if (run.hp < run.max * 0.35 && run.potions.includes("heal")) {
      run = drinkPotion(run, run.potions.indexOf("heal"));
      continue;
    }
    const incoming = incomingDamage(run);
    const block = run.combat.player.block;
    let index = -1;
    if (incoming > block + 4) {
      index = run.combat.hand.findIndex((card) => {
        const def = cardById(card.id);
        return def.type !== "attack" && blockValue(card.id, card.up) > 0 && (card.up ? def.costUp : def.cost) <= run.combat!.energy;
      });
    }
    if (index < 0) {
      let best = -1;
      run.combat.hand.forEach((card, cardIndex) => {
        const def = cardById(card.id);
        const cost = card.up ? def.costUp : def.cost;
        if (cost > run.combat!.energy || def.id === "wound") return;
        const value = cardValue(card.id, card.up) + (def.type === "power" ? 3 : 0);
        if (value > best) {
          best = value;
          index = cardIndex;
        }
      });
    }
    if (index < 0) {
      const before = run.combat.turn;
      run = endTurn(run);
      if (run.phase === "combat" && run.combat && run.combat.turn === before) break;
      continue;
    }
    const target = run.combat.enemies.findIndex((enemy) => enemy.hp > 0);
    run = playCard(run, index, Math.max(0, target));
  }
  return run;
}

function chooseNode(run: RunState) {
  const nodes = reachable(run);
  if (!nodes.length) return null;
  if (run.hp < run.max * 0.5) {
    const rest = nodes.find((node) => node.type === "rest");
    if (rest) return rest;
  }
  const battle = nodes.find((node) => node.type === "battle" || node.type === "elite" || node.type === "boss");
  if (battle) return battle;
  return nodes[0];
}

export function simulateRun(character: "photo" | "brew" | "cat", seed: number, ascension = 0) {
  let run = createRun(character, ascension, seed);
  let steps = 0;
  while (run.phase !== "win" && run.phase !== "dead" && steps < 250) {
    steps += 1;
    if (run.phase === "map") {
      const node = chooseNode(run);
      if (!node) break;
      run = enterNode(run, node.id);
    } else if (run.phase === "combat") {
      run = actCombat(run);
    } else if (run.phase === "reward") {
      const choice = [...run.rewardCards].sort((a, b) => cardValue(b, false) - cardValue(a, false))[0];
      run = takeRewardCard(run, run.deck.length > 18 ? null : choice ?? null);
      if (run.rewardRelic) run = takeRewardRelic(run);
      if (run.phase === "reward") run = skipRewards(run);
    } else if (run.phase === "rest") {
      const upgrade = run.deck.find((card) => !card.up && card.id !== "wound" && cardById(card.id).type === "attack");
      run = run.hp < run.max * 0.72 || !upgrade ? restHeal(run) : restUpgrade(run, upgrade.uid);
    } else if (run.phase === "shop") {
      const strike = run.deck.find((card) => card.id === "strike" || card.id === "scratch");
      if (strike && run.gold >= (run.shop?.removePrice ?? 999) && run.deck.length > 8) run = removeCard(run, strike.uid);
      const relic = run.shop?.relics[0];
      if (relic && run.gold >= relic.price) run = buyRelic(run, 0);
      const card = run.shop?.cards.slice().sort((a, b) => cardValue(b.id, false) - cardValue(a.id, false))[0];
      const cardIndex = card ? run.shop?.cards.findIndex((item) => item.id === card.id) ?? -1 : -1;
      if (card && cardIndex >= 0 && run.gold >= card.price) run = buyCard(run, cardIndex);
      if (run.phase === "shop") run = leaveShop(run);
    } else if (run.phase === "event") {
      run = chooseEvent(run, run.hp < run.max * 0.45 ? 1 : 0);
    } else if (run.phase === "treasure") {
      run = takeTreasure(run);
    } else break;
  }
  return { win: run.phase === "win", floor: run.floor, phase: run.phase, hp: run.hp, steps };
}

export function simulateBatch(count = 24) {
  const characters = ["photo", "brew"] as const;
  const results = [];
  for (let i = 0; i < count; i += 1) {
    const character = characters[i % characters.length];
    results.push(simulateRun(character, 1000 + i * 17));
  }
  const wins = results.filter((item) => item.win).length;
  const avgFloor = results.reduce((sum, item) => sum + item.floor, 0) / results.length;
  return { wins, runs: results.length, avgFloor, sample: results.slice(0, 6) };
}
