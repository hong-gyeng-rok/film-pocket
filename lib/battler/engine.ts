import {
  CHARACTERS,
  ENEMY_MAP,
  EVENTS,
  POTIONS,
  RELICS,
  cardById,
  cardsFor,
  enemiesFor,
} from "@/lib/battler/content";
import type {
  CardInst,
  CombatState,
  Effect,
  EnemyState,
  MapNode,
  NodeType,
  RunState,
  ShopState,
  Unit,
} from "@/lib/battler/types";
import type { CharacterId } from "@/lib/battler/types";

export function roll(run: RunState) {
  run.rng = (Math.imul(run.rng ^ (run.rng >>> 15), 0x45d9f3b) + 0x9e3779b9) >>> 0;
  return run.rng / 4294967296;
}

function pick<T>(run: RunState, items: T[]) {
  return items[Math.floor(roll(run) * items.length)];
}

function shuffle<T>(run: RunState, items: T[]) {
  const next = items.slice();
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(roll(run) * (i + 1));
    const tmp = next[i];
    next[i] = next[j];
    next[j] = tmp;
  }
  return next;
}

function blankUnit(max: number): Unit {
  return { hp: max, max, block: 0, strength: 0, dex: 0, weak: 0, vuln: 0, poison: 0, thorns: 0 };
}

function makeCard(run: RunState, id: string, up = false): CardInst {
  run.uid += 1;
  return { uid: run.uid, id, up };
}

export function emptyMeta() {
  return { wins: 0, runs: 0, bestFloor: 0, ascensionUnlocked: 0, cat: false, lastSeed: 0 };
}

export function createRun(character: CharacterId, ascension: number, seed: number): RunState {
  const hero = CHARACTERS.find((item) => item.id === character) ?? CHARACTERS[0];
  const run: RunState = {
    v: 2,
    seed,
    rng: seed || 1,
    character,
    ascension,
    act: 1,
    floor: 0,
    hp: hero.max,
    max: hero.max,
    gold: ascension >= 2 ? 35 : 70,
    deck: [],
    relics: [],
    potions: [null, null, null],
    map: [],
    position: null,
    phase: "map",
    combat: null,
    rewardCards: [],
    rewardRelic: null,
    rewardPotion: null,
    rewardGold: 0,
    shop: null,
    eventId: null,
    uid: 0,
    removes: 0,
    stats: { damage: 0, healed: 0, cardsPlayed: 0, fights: 0, elites: 0 },
    note: `${hero.name}의 원정이 시작됩니다.`,
  };
  run.deck = hero.deck.map((id) => makeCard(run, id));
  if (ascension >= 5) run.deck.push(makeCard(run, "wound"));
  run.map = buildAct(run, 1);
  return run;
}

function buildAct(run: RunState, act: 1 | 2): MapNode[] {
  const rows = 8;
  const byRow: MapNode[][] = [];
  const nodes: MapNode[] = [];
  for (let row = 0; row < rows; row += 1) {
    const count = row === rows - 1 ? 1 : 2 + (Math.floor(roll(run) * 2));
    const rowNodes: MapNode[] = [];
    for (let col = 0; col < count; col += 1) {
      const node: MapNode = {
        id: `${act}-${row}-${col}`,
        act,
        row,
        col,
        type: nodeType(run, row, rows),
        edges: [],
        cleared: false,
      };
      rowNodes.push(node);
      nodes.push(node);
    }
    byRow.push(rowNodes);
  }
  for (let row = 0; row < rows - 1; row += 1) {
    for (const node of byRow[row]) {
      const next = byRow[row + 1];
      const index = Math.min(next.length - 1, Math.floor((node.col / Math.max(1, byRow[row].length)) * next.length + roll(run)));
      const target = next[Math.max(0, Math.min(next.length - 1, index))];
      node.edges.push(target.id);
      if (next.length > 1 && roll(run) < 0.6) {
        const extra = next[(next.indexOf(target) + 1) % next.length];
        if (!node.edges.includes(extra.id)) node.edges.push(extra.id);
      }
    }
    for (const node of byRow[row + 1]) {
      if (byRow[row].some((prev) => prev.edges.includes(node.id))) continue;
      const prev = byRow[row][Math.floor(roll(run) * byRow[row].length)];
      prev.edges.push(node.id);
    }
  }
  return nodes;
}

function nodeType(run: RunState, row: number, rows: number): NodeType {
  if (row === rows - 1) return "boss";
  if (row === 0) return "battle";
  const value = roll(run);
  if (row === 3) return value < 0.5 ? "rest" : "shop";
  if (row === 5) return value < 0.55 ? "elite" : "rest";
  if (value < 0.46) return "battle";
  if (value < 0.62) return "event";
  if (value < 0.74) return "treasure";
  if (value < 0.86) return "shop";
  return "rest";
}

export function reachable(run: RunState) {
  const map = run.map.filter((node) => node.act === run.act);
  if (!run.position) return map.filter((node) => node.row === 0);
  const current = map.find((node) => node.id === run.position);
  if (!current) return [];
  return map.filter((node) => current.edges.includes(node.id) && !node.cleared);
}

export function enterNode(run: RunState, nodeId: string): RunState {
  const next = structuredClone(run);
  const node = next.map.find((item) => item.id === nodeId);
  if (!node || !reachable(next).some((item) => item.id === nodeId)) return run;
  next.position = nodeId;
  next.note = "";
  if (node.type === "battle" || node.type === "elite" || node.type === "boss") return startCombat(next, node.type);
  if (node.type === "rest") {
    next.phase = "rest";
    return next;
  }
  if (node.type === "shop") {
    next.shop = makeShop(next);
    next.phase = "shop";
    return next;
  }
  if (node.type === "event") {
    next.eventId = pick(next, EVENTS).id;
    next.phase = "event";
    return next;
  }
  next.phase = "treasure";
  return next;
}

function startCombat(run: RunState, type: "battle" | "elite" | "boss"): RunState {
  const kind = type === "battle" ? "normal" : type === "elite" ? "elite" : "boss";
  const pool = enemiesFor(run.act, kind);
  const first = pick(run, pool);
  const enemies = [makeEnemy(run, first.id)];
  if (type === "battle" && roll(run) < 0.28) {
    const second = pick(run, enemiesFor(run.act, "normal").filter((enemy) => enemy.hp <= 40));
    if (second) enemies.push(makeEnemy(run, second.id));
  }
  const combat = blankCombat(run);
  combat.draw = shuffle(run, run.deck.map((card) => ({ ...card })));
  combat.enemies = enemies;
  run.combat = combat;
  run.phase = "combat";
  run.stats.fights += 1;
  if (type === "elite") run.stats.elites += 1;
  startPlayerTurn(run, true);
  if (run.hp <= 0) run.phase = "dead";
  if (combat.enemies.every((enemy) => enemy.hp <= 0)) return winCombat(run);
  return run;
}

function makeEnemy(run: RunState, id: string): EnemyState {
  const def = ENEMY_MAP[id];
  const hp = Math.round(def.hp * (run.ascension >= 1 ? 1.18 : 1));
  return { ...blankUnit(hp), defId: id, intent: 0, phased: false };
}

function blankCombat(run: RunState): CombatState {
  const energyMax = 3 + (run.relics.includes("battery") ? 1 : 0);
  return {
    player: { ...blankUnit(run.max), hp: run.hp },
    energy: energyMax,
    energyMax,
    hand: [],
    draw: [],
    discard: [],
    exhaust: [],
    powers: [],
    enemies: [],
    turn: 0,
    exposure: 0,
    ferment: 0,
    attacked: false,
    poisonOnHit: run.relics.includes("venom") ? 1 : 0,
    extraDraw: 0,
    selfHarm: 0,
    strPerTurn: 0,
    ghostReady: run.relics.includes("ghost"),
    bellReady: run.relics.includes("bell"),
    firstTurn: true,
    bonusDamage: 0,
    exposePerTurn: 0,
    fermentPerTurn: 0,
    log: [],
  };
}

function startPlayerTurn(run: RunState, opening: boolean) {
  const combat = run.combat;
  if (!combat) return;
  combat.player.block = 0;
  combat.energy = combat.energyMax;
  combat.attacked = false;
  combat.turn += 1;
  combat.exposure += combat.exposePerTurn;
  combat.ferment += combat.fermentPerTurn;
  if (!opening && combat.strPerTurn) combat.player.strength += combat.strPerTurn;
  if (!opening && combat.selfHarm) hurtPlayer(run, combat.selfHarm);
  if (combat.player.poison > 0) {
    const kept = combat.player.block;
    combat.player.block = 0;
    hurtPlayer(run, combat.player.poison);
    combat.player.block = kept;
    combat.log.unshift(`독 ${combat.player.poison}`);
    combat.player.poison = Math.max(0, combat.player.poison - 1);
  }
  if (run.character === "brew" && combat.ferment > 0) {
    const enemy = combat.enemies.find((item) => item.hp > 0);
    if (enemy) dealDamage(run, combat.enemies.indexOf(enemy), combat.ferment, true);
    combat.ferment = Math.max(0, combat.ferment - 1);
  }
  if (combat.turn >= 12) {
    for (const enemy of combat.enemies) enemy.strength += 2;
  }
  if (opening) {
    if (run.relics.includes("filter")) combat.player.strength += 1;
    if (run.relics.includes("shutter")) gainBlock(combat, 6);
    if (run.relics.includes("nuruk")) {
      if (run.character === "brew") combat.ferment += 2;
      else gainBlock(combat, 6);
    }
  }
  const bonus = opening && run.relics.includes("tongs") ? 1 : 0;
  drawCards(run, 5 + combat.extraDraw + bonus);
  combat.firstTurn = false;
  if (run.hp <= 0) run.phase = "dead";
}

function drawCards(run: RunState, count: number) {
  const combat = run.combat;
  if (!combat) return;
  for (let i = 0; i < count; i += 1) {
    if (!combat.draw.length) {
      combat.draw = shuffle(run, combat.discard);
      combat.discard = [];
    }
    const card = combat.draw.pop();
    if (!card) break;
    combat.hand.push(card);
  }
}

function gainBlock(combat: CombatState, amount: number) {
  const total = amount + combat.player.dex;
  combat.player.block += Math.max(0, total);
}

function dealDamage(run: RunState, enemyIndex: number, amount: number, raw = false) {
  const combat = run.combat;
  if (!combat) return 0;
  const enemy = combat.enemies[enemyIndex];
  if (!enemy || enemy.hp <= 0) return 0;
  let damage = raw ? amount : amount + combat.player.strength + combat.bonusDamage + (combat.bellReady ? 4 : 0);
  if (!raw && combat.bellReady) combat.bellReady = false;
  if (!raw && combat.player.weak > 0) damage = Math.ceil(damage * 0.75);
  if (enemy.vuln > 0) damage = Math.floor(damage * 1.5);
  const dealt = Math.max(0, damage - enemy.block);
  enemy.block = Math.max(0, enemy.block - damage);
  enemy.hp -= dealt;
  run.stats.damage += dealt;
  if (enemy.thorns && !raw) hurtPlayer(run, enemy.thorns);
  combat.log.unshift(`${dealt} 피해`);
  return dealt;
}

function hurtPlayer(run: RunState, amount: number) {
  const combat = run.combat;
  if (!combat || amount <= 0) return;
  let left = amount;
  if (combat.player.block >= left) {
    combat.player.block -= left;
    return;
  }
  left -= combat.player.block;
  combat.player.block = 0;
  combat.player.hp = Math.max(0, combat.player.hp - left);
  run.hp = combat.player.hp;
  if (run.hp <= 0 && combat.ghostReady) {
    run.hp = 1;
    combat.player.hp = 1;
    combat.ghostReady = false;
    combat.log.unshift("유령 필름이 한 번 막아 줍니다");
  }
}

export function playCard(run: RunState, handIndex: number, enemyIndex = 0): RunState {
  if (run.phase !== "combat" || !run.combat) return run;
  const peek = run.combat.hand[handIndex];
  if (!peek) return run;
  const def = cardById(peek.id);
  const cost = peek.up ? def.costUp : def.cost;
  if (run.combat.energy < cost) return run;
  const alive = run.combat.enemies.some((enemy) => enemy.hp > 0);
  if (def.target !== "self" && !alive) return run;
  const next = structuredClone(run);
  const combat = next.combat;
  if (!combat) return run;
  const card = combat.hand[handIndex];
  combat.energy -= cost;
  if (def.type === "attack" && next.character === "photo" && combat.exposure >= 3) {
    combat.exposure -= 3;
    combat.bonusDamage += 8;
  }
  const effects = card.up ? def.up : def.effects;
  if (def.id === "macro" && combat.exposure >= 2) drawCards(next, 2);
  if (def.id === "darkroom") combat.exposePerTurn += card.up ? 2 : 1;
  if (def.id === "yeast") combat.fermentPerTurn += card.up ? 2 : 1;
  if (def.id === "distill") {
    dealDamage(next, livingIndex(combat, enemyIndex), combat.ferment + (card.up ? 4 : 0));
  }
  const targets = def.target === "all"
    ? combat.enemies.map((_, index) => index).filter((index) => combat.enemies[index].hp > 0)
    : def.target === "enemy"
      ? [livingIndex(combat, enemyIndex)]
      : [-1];
  for (const target of targets) applyEffects(next, effects, target);
  combat.bonusDamage = 0;
  if (def.type === "attack") {
    if (next.character === "photo") combat.exposure += 1;
    if (next.character === "cat" && !combat.attacked) drawCards(next, 1);
    combat.attacked = true;
    if (combat.poisonOnHit > 0) {
      const enemy = combat.enemies[livingIndex(combat, enemyIndex)];
      if (enemy && enemy.hp > 0) enemy.poison += combat.poisonOnHit;
    }
  }
  combat.hand.splice(handIndex, 1);
  if (def.type === "power") combat.powers.push(card);
  else if (def.exhaust || def.id === "wound") combat.exhaust.push(card);
  else combat.discard.push(card);
  next.stats.cardsPlayed += 1;
  combat.log.unshift(def.name);
  combat.log = combat.log.slice(0, 6);
  if (combat.enemies.every((enemy) => enemy.hp <= 0)) return winCombat(next);
  if (next.hp <= 0) next.phase = "dead";
  return next;
}

function livingIndex(combat: CombatState, prefer: number) {
  if (combat.enemies[prefer] && combat.enemies[prefer].hp > 0) return prefer;
  const index = combat.enemies.findIndex((enemy) => enemy.hp > 0);
  return index < 0 ? 0 : index;
}

function applyEffects(run: RunState, effects: Effect[], enemyIndex: number) {
  const combat = run.combat;
  if (!combat) return;
  for (const effect of effects) {
    if (effect.op === "damage" && effect.n > 0) dealDamage(run, enemyIndex, effect.n);
    if (effect.op === "hits") {
      for (let i = 0; i < effect.n; i += 1) dealDamage(run, enemyIndex, effect.d);
    }
    if (effect.op === "execute") {
      const enemy = combat.enemies[enemyIndex];
      if (enemy && enemy.hp > 0 && enemy.hp * 2 <= enemy.max) dealDamage(run, enemyIndex, effect.n);
    }
    if (effect.op === "block") gainBlock(combat, effect.n);
    if (effect.op === "draw" && effect.n > 0) drawCards(run, effect.n);
    if (effect.op === "strength") combat.player.strength += effect.n;
    if (effect.op === "dex") combat.player.dex += effect.n;
    if (effect.op === "weak" && combat.enemies[enemyIndex]) combat.enemies[enemyIndex].weak += effect.n;
    if (effect.op === "vuln" && combat.enemies[enemyIndex]) {
      const extra = run.relics.includes("neon") ? 1 : 0;
      combat.enemies[enemyIndex].vuln += effect.n + extra;
    }
    if (effect.op === "poison" && combat.enemies[enemyIndex]) combat.enemies[enemyIndex].poison += effect.n;
    if (effect.op === "energy") combat.energy += effect.n;
    if (effect.op === "heal") {
      const healed = Math.min(effect.n, run.max - combat.player.hp);
      combat.player.hp += healed;
      run.hp = combat.player.hp;
      run.stats.healed += healed;
    }
    if (effect.op === "thorns") combat.player.thorns += effect.n;
    if (effect.op === "expose") combat.exposure += effect.n;
    if (effect.op === "ferment") combat.ferment += effect.n;
    if (effect.op === "powerStr") combat.strPerTurn += effect.n;
    if (effect.op === "powerDraw") combat.extraDraw += effect.n;
    if (effect.op === "powerPoison") combat.poisonOnHit += effect.n;
    if (effect.op === "powerEnergy") combat.energyMax += effect.n;
    if (effect.op === "powerHarm") combat.selfHarm += effect.n;
  }
}

export function endTurn(run: RunState): RunState {
  if (run.phase !== "combat" || !run.combat) return run;
  const next = structuredClone(run);
  const combat = next.combat;
  if (!combat) return run;
  combat.discard.push(...combat.hand);
  combat.hand = [];
  combat.player.weak = Math.max(0, combat.player.weak - 1);
  combat.player.vuln = Math.max(0, combat.player.vuln - 1);
  for (const enemy of combat.enemies) {
    if (enemy.hp <= 0) continue;
    enemy.block = 0;
    if (enemy.poison > 0) {
      enemy.hp -= enemy.poison;
      next.stats.damage += enemy.poison;
      enemy.poison = Math.max(0, enemy.poison - 1);
    }
    const def = ENEMY_MAP[enemy.defId];
    if (!enemy.phased && def.phase2 && enemy.hp * 2 <= enemy.max) {
      enemy.phased = true;
      enemy.intent = 0;
      combat.log.unshift(`${def.name}의 2단계`);
    }
    const pattern = enemy.phased && def.phase2 ? def.phase2 : def.pattern;
    const step = pattern[enemy.intent % pattern.length];
    const hits = step.hits ?? 1;
    if (step.attack) {
      for (let i = 0; i < hits; i += 1) {
        hurtPlayer(next, step.attack + enemy.strength + (next.ascension >= 3 ? 2 : 0));
        if (combat.player.thorns) enemy.hp -= combat.player.thorns;
      }
    }
    if (step.block) enemy.block += step.block;
    if (step.weak) combat.player.weak += step.weak;
    if (step.vuln) combat.player.vuln += step.vuln;
    if (step.poison) combat.player.poison += step.poison;
    if (step.strength) enemy.strength += step.strength;
    enemy.intent += 1;
    enemy.weak = Math.max(0, enemy.weak - 1);
    enemy.vuln = Math.max(0, enemy.vuln - 1);
  }
  next.hp = combat.player.hp;
  if (next.hp <= 0) {
    next.phase = "dead";
    next.note = "원정이 여기서 끊겼습니다.";
    return next;
  }
  if (combat.enemies.every((enemy) => enemy.hp <= 0)) return winCombat(next);
  startPlayerTurn(next, false);
  if (next.hp <= 0) {
    next.phase = "dead";
    return next;
  }
  if (combat.enemies.every((enemy) => enemy.hp <= 0)) return winCombat(next);
  return next;
}

function winCombat(run: RunState): RunState {
  const node = run.map.find((item) => item.id === run.position);
  const kind = node?.type;
  let gold = kind === "boss" ? 78 : kind === "elite" ? 46 : 20 + Math.floor(roll(run) * 8);
  if (kind === "elite" && run.relics.includes("key")) gold += 20;
  if (run.relics.includes("map")) gold = Math.round(gold * 1.25);
  run.gold += gold;
  run.rewardGold = gold;
  if (run.relics.includes("cup")) {
    run.hp = Math.min(run.max, run.hp + 3);
    run.stats.healed += 3;
  }
  const pool = cardsFor(run.character);
  run.rewardCards = [];
  const bag = shuffle(run, pool);
  for (const item of bag) {
    if (run.rewardCards.length >= 3) break;
    const chance = item.rarity === "rare" ? 0.12 : item.rarity === "uncommon" ? 0.38 : 0.7;
    if (roll(run) < chance || item.rarity === "common") run.rewardCards.push(item.id);
  }
  while (run.rewardCards.length < 3) run.rewardCards.push(pick(run, pool).id);
  run.rewardRelic = kind === "elite" || kind === "boss" ? unusedRelic(run) : null;
  run.rewardPotion = roll(run) < 0.35 ? pick(run, POTIONS).id : null;
  run.combat = null;
  run.phase = "reward";
  run.note = `골드 ${gold}을 얻었습니다.`;
  return run;
}

function unusedRelic(run: RunState) {
  const pool = RELICS.filter((relic) => !run.relics.includes(relic.id));
  return pool.length ? pick(run, pool).id : null;
}

export function takeRewardCard(run: RunState, id: string | null): RunState {
  const next = structuredClone(run);
  if (id) next.deck.push(makeCard(next, id));
  next.rewardCards = [];
  return maybeLeaveReward(next);
}

export function takeRewardRelic(run: RunState): RunState {
  if (!run.rewardRelic) return run;
  const next = structuredClone(run);
  gainRelic(next, next.rewardRelic as string);
  next.rewardRelic = null;
  return maybeLeaveReward(next);
}

export function takeRewardPotion(run: RunState): RunState {
  if (!run.rewardPotion) return run;
  const next = structuredClone(run);
  const slot = next.potions.findIndex((item) => item == null);
  if (slot >= 0) next.potions[slot] = next.rewardPotion;
  next.rewardPotion = null;
  return maybeLeaveReward(next);
}

function maybeLeaveReward(run: RunState) {
  if (run.rewardCards.length || run.rewardRelic || run.rewardPotion) return run;
  return finishNode(run);
}

export function skipRewards(run: RunState) {
  const next = structuredClone(run);
  next.rewardCards = [];
  next.rewardRelic = null;
  next.rewardPotion = null;
  return finishNode(next);
}

function finishNode(run: RunState) {
  const node = run.map.find((item) => item.id === run.position);
  if (node) node.cleared = true;
  run.floor += 1;
  run.shop = null;
  run.eventId = null;
  if (node?.type === "boss" && run.act === 1) {
    run.act = 2;
    run.position = null;
    run.map = buildAct(run, 2);
    run.hp = Math.min(run.max, run.hp + Math.round(run.max * 0.2));
    run.phase = "map";
    run.note = "2막. 골목이 더 깊어졌습니다.";
    return run;
  }
  if (node?.type === "boss") {
    run.phase = "win";
    run.note = "골목의 손님이 셔터를 내렸습니다.";
    return run;
  }
  run.phase = "map";
  return run;
}

export function restHeal(run: RunState) {
  const next = structuredClone(run);
  const ratio = next.ascension >= 4 ? 0.22 : 0.32;
  const bonus = next.relics.includes("bun") ? 8 : 0;
  const healed = Math.min(next.max - next.hp, Math.round(next.max * ratio) + bonus);
  next.hp += healed;
  next.stats.healed += healed;
  next.note = `체력 ${healed} 회복`;
  return finishNode(next);
}

export function restUpgrade(run: RunState, uid: number) {
  const next = structuredClone(run);
  const card = next.deck.find((item) => item.uid === uid);
  if (!card || card.up || card.id === "wound") return run;
  card.up = true;
  next.note = `${cardById(card.id).name} 강화`;
  return finishNode(next);
}

function priceOf(run: RunState, base: number) {
  return Math.max(1, Math.round(base * (run.relics.includes("wallet") ? 0.85 : 1)));
}

function makeShop(run: RunState): ShopState {
  const cards = shuffle(run, cardsFor(run.character)).slice(0, 5).map((item) => ({
    id: item.id,
    price: priceOf(run, item.rarity === "rare" ? 120 : item.rarity === "uncommon" ? 75 : 50),
  }));
  const relics = shuffle(run, RELICS.filter((item) => !run.relics.includes(item.id))).slice(0, 3).map((item) => ({
    id: item.id,
    price: priceOf(run, 155),
  }));
  const potions = shuffle(run, POTIONS).slice(0, 2).map((item) => ({ id: item.id, price: priceOf(run, 48) }));
  return { cards, relics, potions, removePrice: priceOf(run, 70 + run.removes * 25) };
}

export function buyCard(run: RunState, index: number) {
  const next = structuredClone(run);
  const offer = next.shop?.cards[index];
  if (!offer || next.gold < offer.price) return run;
  next.gold -= offer.price;
  next.deck.push(makeCard(next, offer.id));
  next.shop?.cards.splice(index, 1);
  return next;
}

export function buyRelic(run: RunState, index: number) {
  const next = structuredClone(run);
  const offer = next.shop?.relics[index];
  if (!offer || next.gold < offer.price) return run;
  next.gold -= offer.price;
  gainRelic(next, offer.id);
  next.shop?.relics.splice(index, 1);
  return next;
}

export function buyPotion(run: RunState, index: number) {
  const next = structuredClone(run);
  const offer = next.shop?.potions[index];
  const slot = next.potions.findIndex((item) => item == null);
  if (!offer || slot < 0 || next.gold < offer.price) return run;
  next.gold -= offer.price;
  next.potions[slot] = offer.id;
  next.shop?.potions.splice(index, 1);
  return next;
}

export function removeCard(run: RunState, uid: number) {
  const next = structuredClone(run);
  if (!next.shop || next.gold < next.shop.removePrice || next.deck.length <= 5) return run;
  const index = next.deck.findIndex((card) => card.uid === uid);
  if (index < 0) return run;
  next.gold -= next.shop.removePrice;
  next.deck.splice(index, 1);
  next.removes += 1;
  next.shop.removePrice = priceOf(next, 70 + next.removes * 25);
  return next;
}

export function leaveShop(run: RunState) {
  return finishNode(structuredClone(run));
}

export function chooseEvent(run: RunState, choice: 0 | 1) {
  const next = structuredClone(run);
  const id = next.eventId;
  if (choice === 0 && id === "alley") {
    next.hp = Math.max(1, next.hp - 6);
    next.gold += 30;
  } else if (choice === 1 && id === "alley") {
    next.hp = Math.min(next.max, next.hp + 8);
  } else if (choice === 0 && id === "film") {
    next.deck.push(makeCard(next, pick(next, cardsFor(next.character)).id));
  } else if (choice === 1 && id === "film") {
    next.gold += 20;
  } else if (choice === 0 && id === "jar") {
    next.hp = Math.min(next.max, next.hp + 10);
    next.deck.push(makeCard(next, "wound"));
  } else if (choice === 1 && id === "jar") {
    next.gold += 15;
  } else if (choice === 0 && id === "cat") {
    if (next.gold >= 25) {
      next.gold -= 25;
      next.hp = Math.min(next.max, next.hp + 12);
    }
  } else if (choice === 0 && id === "neon") {
    const card = next.deck.find((item) => !item.up && item.id !== "wound");
    if (card) card.up = true;
  } else if (choice === 1 && id === "neon") {
    next.max += 4;
    next.hp += 4;
  } else if (choice === 0 && id === "debt") {
    next.gold = Math.max(0, next.gold - 40);
    next.deck.push(makeCard(next, "focus"));
  } else if (choice === 1 && id === "debt") {
    next.hp = Math.max(1, next.hp - 8);
    next.gold += 25;
  } else if (choice === 0 && id === "shrine") {
    const slot = next.potions.findIndex((item) => item == null);
    if (slot >= 0) next.potions[slot] = pick(next, POTIONS).id;
  } else if (choice === 1 && id === "shrine") {
    next.hp = Math.min(next.max, next.hp + 9);
  } else if (choice === 0 && id === "camera") {
    const rares = cardsFor(next.character).filter((item) => item.rarity === "rare");
    next.deck.push(makeCard(next, pick(next, rares).id));
  } else if (choice === 1 && id === "camera") {
    next.gold += 35;
  }
  return finishNode(next);
}

export function takeTreasure(run: RunState) {
  const next = structuredClone(run);
  const relic = unusedRelic(next);
  if (relic) gainRelic(next, relic);
  else next.gold += 40;
  next.note = relic ? `${RELICS.find((item) => item.id === relic)?.name}을 찾았습니다.` : "골드 40";
  return finishNode(next);
}

function gainRelic(run: RunState, id: string) {
  if (run.relics.includes(id)) return;
  run.relics.push(id);
  if (id === "strap") {
    run.max += 10;
    run.hp += 10;
  }
  if (id === "canister" && run.potions.length < 4) run.potions.push(null);
  if (id === "battery" && run.combat) run.combat.energyMax += 1;
}

export function drinkPotion(run: RunState, slot: number, enemyIndex = 0): RunState {
  const id = run.potions[slot];
  if (!id) return run;
  const next = structuredClone(run);
  next.potions[slot] = null;
  if (id === "heal") {
    const healed = Math.min(14, next.max - next.hp);
    next.hp += healed;
    if (next.combat) next.combat.player.hp = next.hp;
    next.stats.healed += healed;
  }
  if (!next.combat) return next;
  if (id === "block") gainBlock(next.combat, 14);
  if (id === "strength") next.combat.player.strength += 2;
  if (id === "poison") {
    const enemy = next.combat.enemies[livingIndex(next.combat, enemyIndex)];
    if (enemy) enemy.poison += 6;
  }
  if (id === "fire") dealDamage(next, livingIndex(next.combat, enemyIndex), 16, true);
  if (id === "weak") {
    const enemy = next.combat.enemies[livingIndex(next.combat, enemyIndex)];
    if (enemy) enemy.weak += 3;
  }
  if (id === "energy") next.combat.energy += 2;
  if (id === "draw") drawCards(next, 3);
  if (next.combat.enemies.every((enemy) => enemy.hp <= 0)) return winCombat(next);
  return next;
}

export function intentOf(enemy: EnemyState, ascension: number) {
  const def = ENEMY_MAP[enemy.defId];
  const pattern = enemy.phased && def.phase2 ? def.phase2 : def.pattern;
  const step = pattern[enemy.intent % pattern.length];
  const attack = step.attack ? step.attack + enemy.strength + (ascension >= 3 ? 2 : 0) : 0;
  const parts = [
    attack ? `공격 ${attack}${step.hits && step.hits > 1 ? `×${step.hits}` : ""}` : "",
    step.block ? `방어 ${step.block}` : "",
    step.weak ? `약화 ${step.weak}` : "",
    step.vuln ? `취약 ${step.vuln}` : "",
    step.poison ? `독 ${step.poison}` : "",
    step.strength ? `힘 ${step.strength}` : "",
  ].filter(Boolean);
  return parts.join(" · ") || "대기";
}

export function incomingDamage(run: RunState) {
  if (!run.combat) return 0;
  return run.combat.enemies.reduce((sum, enemy) => {
    if (enemy.hp <= 0) return sum;
    const def = ENEMY_MAP[enemy.defId];
    const pattern = enemy.phased && def.phase2 ? def.phase2 : def.pattern;
    const step = pattern[enemy.intent % pattern.length];
    if (!step.attack) return sum;
    const hits = step.hits ?? 1;
    return sum + (step.attack + enemy.strength + (run.ascension >= 3 ? 2 : 0)) * hits;
  }, 0);
}
