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
  CharacterId,
  CombatState,
  Effect,
  EnemyState,
  MapNode,
  NodeType,
  RunState,
  ShopState,
  Unit,
} from "@/lib/battler/types";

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
    const count = row === rows - 1 ? 1 : 2 + Math.floor(roll(run) * 2);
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

export function nextRowPreview(run: RunState, node: MapNode): MapNode[] {
  const map = run.map.filter((item) => item.act === run.act);
  return map.filter((item) => node.edges.includes(item.id));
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
    next.shop = makeShop(next, false);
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
    cardsThisTurn: 0,
    attacksThisTurn: 0,
    nextEnergy: 0,
    nextAtkBonus: run.relics.includes("mirrorLens") ? 6 : 0,
    blockPerTurn: 0,
    retainPerTurn: 0,
    pyreDamage: 0,
    pyreBlock: 0,
    comboDraw: 0,
    comboBlock: 0,
    amuletReady: run.relics.includes("amulet"),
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
  combat.energy = combat.energyMax + (combat.nextEnergy ?? 0);
  combat.nextEnergy = 0;
  combat.attacked = false;
  combat.cardsThisTurn = 0;
  combat.attacksThisTurn = 0;
  combat.turn += 1;
  combat.exposure += combat.exposePerTurn;
  combat.ferment += combat.fermentPerTurn;
  if ((combat.blockPerTurn ?? 0) > 0) gainBlock(combat, combat.blockPerTurn);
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
    if (combat.hand.length >= 10) break;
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

function exhaustCard(run: RunState, card: CardInst) {
  const combat = run.combat;
  if (!combat) return;
  combat.exhaust.push(card);

  // Occult passive: exhausting a card deals 4 to all enemies and grants 2 block
  const omenDmg = (run.character === "occult" ? 4 : 0) + (combat.pyreDamage ?? 0);
  const omenBlock =
    (run.character === "occult" ? 2 : 0) +
    (combat.pyreBlock ?? 0) +
    (run.relics.includes("ashUrn") ? 3 : 0);

  if (omenBlock > 0) gainBlock(combat, omenBlock);
  if (omenDmg > 0) {
    combat.enemies.forEach((enemy, idx) => {
      if (enemy.hp > 0) dealDamage(run, idx, omenDmg, true);
    });
    combat.log.unshift(`징조 불꽃 ${omenDmg}`);
  }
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

  // Splice card out of hand first so draw/addCard/exhaustRandom never shift its index
  const [card] = combat.hand.splice(handIndex, 1);
  combat.energy -= cost;
  combat.cardsThisTurn = (combat.cardsThisTurn ?? 0) + 1;

  if (def.type === "attack") {
    if (next.character === "photo" && combat.exposure >= 3) {
      combat.exposure -= 3;
      combat.bonusDamage += 8;
    }
    if ((combat.nextAtkBonus ?? 0) > 0) {
      combat.bonusDamage += combat.nextAtkBonus;
      combat.nextAtkBonus = 0;
    }
  }

  const effects = card.up ? def.up : def.effects;
  if (def.id === "macro" && combat.exposure >= 2) drawCards(next, 2);
  if (def.id === "darkroom") combat.exposePerTurn += card.up ? 2 : 1;
  if (def.id === "yeast") combat.fermentPerTurn += card.up ? 2 : 1;
  if (def.id === "distill") {
    dealDamage(next, livingIndex(combat, enemyIndex), combat.ferment + (card.up ? 4 : 0));
  }

  const targets =
    def.target === "all"
      ? combat.enemies.map((_, index) => index).filter((index) => combat.enemies[index].hp > 0)
      : def.target === "enemy"
        ? [livingIndex(combat, enemyIndex)]
        : [-1];

  // For multi-target consumeExpose, compute once before applying to all targets
  const consumeExposeEff = effects.find((eff) => eff.op === "consumeExpose");
  let exposedBlast = 0;
  if (consumeExposeEff && consumeExposeEff.op === "consumeExpose") {
    exposedBlast = combat.exposure * consumeExposeEff.per;
    combat.exposure = 0;
  }

  for (const target of targets) {
    if (exposedBlast > 0 && target >= 0) {
      dealDamage(next, target, exposedBlast);
    }
    applyEffects(next, effects, target);
  }
  combat.bonusDamage = 0;

  if (def.type === "attack") {
    combat.attacksThisTurn = (combat.attacksThisTurn ?? 0) + 1;
    if (next.character === "photo") combat.exposure += 1;
    if (next.character === "cat" && !combat.attacked) drawCards(next, 1);
    combat.attacked = true;
    if (combat.poisonOnHit > 0) {
      const enemy = combat.enemies[livingIndex(combat, enemyIndex)];
      if (enemy && enemy.hp > 0) enemy.poison += combat.poisonOnHit;
    }
    if (next.relics.includes("emberStone") && combat.attacksThisTurn % 3 === 0) {
      combat.player.strength += 1;
      combat.log.unshift("불씨 돌: 힘 +1");
    }
  }

  // Combo triggers: every 3rd card in a turn (Shadow passive + WatchTower power)
  if (combat.cardsThisTurn % 3 === 0) {
    if (next.character === "shadow") {
      gainBlock(combat, 4);
      combat.nextAtkBonus = (combat.nextAtkBonus ?? 0) + 4;
      combat.log.unshift("연쇄! 방어 +4 · 다음 공격 +4");
    }
    if ((combat.comboBlock ?? 0) > 0) gainBlock(combat, combat.comboBlock);
    if ((combat.comboDraw ?? 0) > 0) drawCards(next, combat.comboDraw);
  }

  // Compass relic: 4th card in a turn grants +1 energy
  if (combat.cardsThisTurn === 4 && next.relics.includes("compass")) {
    combat.energy += 1;
    combat.log.unshift("나침반: 에너지 +1");
  }

  if (def.type === "power") combat.powers.push(card);
  else if (def.exhaust || def.id === "wound") exhaustCard(next, card);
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
    if (effect.op === "blockDamage") {
      const dmg = Math.floor(combat.player.block * effect.ratio);
      if (dmg > 0) dealDamage(run, enemyIndex, dmg);
    }
    if (effect.op === "ambush") {
      const mult = (combat.cardsThisTurn ?? 1) >= 3 ? 2 : 1;
      dealDamage(run, enemyIndex, effect.n * mult);
    }
    if (effect.op === "comboHits") {
      const count = Math.max(1, combat.cardsThisTurn ?? 1);
      for (let i = 0; i < count; i += 1) dealDamage(run, enemyIndex, effect.d);
    }
    if (effect.op === "exploit") {
      const enemy = combat.enemies[enemyIndex];
      if (enemy && (enemy.vuln > 0 || enemy.weak > 0)) {
        combat.energy += effect.energy;
        drawCards(run, effect.draw);
      }
    }
    if (effect.op === "doublePoison" && combat.enemies[enemyIndex]) {
      combat.enemies[enemyIndex].poison *= 2;
    }
    if (effect.op === "doubleFerment") {
      combat.ferment *= 2;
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
    if (effect.op === "nextEnergy") combat.nextEnergy = (combat.nextEnergy ?? 0) + effect.n;
    if (effect.op === "nextAtk") combat.nextAtkBonus = (combat.nextAtkBonus ?? 0) + effect.n;
    if (effect.op === "heal") {
      const healed = Math.min(effect.n, run.max - combat.player.hp);
      combat.player.hp += healed;
      run.hp = combat.player.hp;
      run.stats.healed += healed;
    }
    if (effect.op === "thorns") combat.player.thorns += effect.n;
    if (effect.op === "expose") combat.exposure += effect.n;
    if (effect.op === "ferment") combat.ferment += effect.n;
    if (effect.op === "addCard") {
      for (let i = 0; i < effect.count; i += 1) {
        const created = makeCard(run, effect.id);
        if (effect.to === "hand" && combat.hand.length < 10) combat.hand.push(created);
        else combat.discard.push(created);
      }
    }
    if (effect.op === "exhaustRandom") {
      for (let i = 0; i < effect.count && combat.hand.length > 0; i += 1) {
        // Prioritize exhausting "wound" first, otherwise exhaust the first card in hand
        let targetIdx = combat.hand.findIndex((c) => c.id === "wound");
        if (targetIdx < 0) targetIdx = 0;
        const [burned] = combat.hand.splice(targetIdx, 1);
        exhaustCard(run, burned);
      }
    }
    if (effect.op === "powerStr") combat.strPerTurn += effect.n;
    if (effect.op === "powerDraw") combat.extraDraw += effect.n;
    if (effect.op === "powerPoison") combat.poisonOnHit += effect.n;
    if (effect.op === "powerEnergy") combat.energyMax += effect.n;
    if (effect.op === "powerHarm") combat.selfHarm += effect.n;
    if (effect.op === "powerBlock") combat.blockPerTurn = (combat.blockPerTurn ?? 0) + effect.n;
    if (effect.op === "powerRetain") combat.retainPerTurn = (combat.retainPerTurn ?? 0) + effect.n;
    if (effect.op === "powerPyre") {
      combat.pyreDamage = (combat.pyreDamage ?? 0) + effect.dmg;
      combat.pyreBlock = (combat.pyreBlock ?? 0) + effect.block;
    }
    if (effect.op === "powerCombo") {
      combat.comboDraw = (combat.comboDraw ?? 0) + effect.draw;
      combat.comboBlock = (combat.comboBlock ?? 0) + effect.block;
    }
  }
}

export function endTurn(run: RunState): RunState {
  if (run.phase !== "combat" || !run.combat) return run;
  const next = structuredClone(run);
  const combat = next.combat;
  if (!combat) return run;

  // Clock passive: carry over up to 2 unspent energy to next turn
  if (next.character === "clock" && combat.energy > 0) {
    const carried = Math.min(2, combat.energy);
    combat.nextEnergy = (combat.nextEnergy ?? 0) + carried;
    combat.log.unshift(`태엽 충전 +${carried}`);
  }

  // Retain mechanic: keep retain cards + up to retainPerTurn/hourglass cards in hand
  const kept: CardInst[] = [];
  const candidates: CardInst[] = [];
  for (const item of combat.hand) {
    if (cardById(item.id).retain) kept.push(item);
    else candidates.push(item);
  }
  const extraRetain = (combat.retainPerTurn ?? 0) + (next.relics.includes("hourglass") ? 1 : 0);
  for (const item of candidates) {
    if (extraRetain > 0 && kept.length < candidates.length && kept.filter((c) => !cardById(c.id).retain).length < extraRetain) {
      kept.push(item);
    } else {
      combat.discard.push(item);
    }
  }
  combat.hand = kept;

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
    if (enemy.hp <= 0) continue;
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
    if (step.weak || step.vuln || step.poison) {
      if (combat.amuletReady) {
        combat.amuletReady = false;
        gainBlock(combat, 6);
        combat.log.unshift("액막이 부적이 디버프를 막았습니다");
      } else {
        if (step.weak) combat.player.weak += step.weak;
        if (step.vuln) combat.player.vuln += step.vuln;
        if (step.poison) combat.player.poison += step.poison;
      }
    }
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
  if ((kind === "elite" || kind === "boss") && run.relics.includes("goldTooth")) {
    run.max += 4;
    run.hp += 4;
  }
  const pool = cardsFor(run.character);
  run.rewardCards = [];
  const bag = shuffle(run, pool);
  for (const item of bag) {
    if (run.rewardCards.length >= 3) break;
    const chance = item.rarity === "rare" ? 0.14 : item.rarity === "uncommon" ? 0.42 : 0.7;
    if (roll(run) < chance || item.rarity === "common") run.rewardCards.push(item.id);
  }
  while (run.rewardCards.length < 3) run.rewardCards.push(pick(run, pool).id);
  run.rewardRelic = kind === "elite" || kind === "boss" ? unusedRelic(run) : null;
  run.rewardPotion = roll(run) < 0.38 ? pick(run, POTIONS).id : null;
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
  const bonus = (next.relics.includes("bun") ? 8 : 0) + (next.relics.includes("coupon") ? 4 : 0);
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

export function restTrain(run: RunState) {
  const next = structuredClone(run);
  next.max += 5;
  next.hp += 5;
  next.note = "단련 완료 · 최대 체력 +5";
  return finishNode(next);
}

export function restPurge(run: RunState, uid: number) {
  const next = structuredClone(run);
  if (next.deck.length <= 5) return run;
  const idx = next.deck.findIndex((item) => item.uid === uid);
  if (idx < 0) return run;
  const removed = next.deck.splice(idx, 1)[0];
  next.note = `${cardById(removed.id).name} 정화(제거)`;
  return finishNode(next);
}

function priceOf(run: RunState, base: number) {
  return Math.max(1, Math.round(base * (run.relics.includes("wallet") ? 0.85 : 1)));
}

function removePriceOf(run: RunState) {
  const discount = run.relics.includes("coupon") ? 20 : 0;
  return priceOf(run, Math.max(15, 70 + run.removes * 25 - discount));
}

function makeShop(run: RunState, rerolled: boolean): ShopState {
  const cards = shuffle(run, cardsFor(run.character)).slice(0, 5).map((item) => ({
    id: item.id,
    price: priceOf(run, item.rarity === "rare" ? 120 : item.rarity === "uncommon" ? 75 : 50),
  }));
  const relics = shuffle(run, RELICS.filter((item) => !run.relics.includes(item.id))).slice(0, 3).map((item) => ({
    id: item.id,
    price: priceOf(run, 155),
  }));
  const potions = shuffle(run, POTIONS).slice(0, 2).map((item) => ({ id: item.id, price: priceOf(run, 48) }));
  return {
    cards,
    relics,
    potions,
    removePrice: removePriceOf(run),
    upgradePrice: priceOf(run, 60),
    rerollPrice: priceOf(run, 35),
    rerolled,
  };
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
  next.shop.removePrice = removePriceOf(next);
  return next;
}

export function shopUpgrade(run: RunState, uid: number) {
  const next = structuredClone(run);
  const price = next.shop?.upgradePrice ?? priceOf(next, 60);
  if (!next.shop || next.gold < price) return run;
  const card = next.deck.find((item) => item.uid === uid);
  if (!card || card.up || card.id === "wound") return run;
  next.gold -= price;
  card.up = true;
  next.shop.upgradePrice = priceOf(next, 85);
  return next;
}

export function rerollShop(run: RunState) {
  const next = structuredClone(run);
  if (!next.shop || next.shop.rerolled) return run;
  const price = next.shop.rerollPrice ?? priceOf(next, 35);
  if (next.gold < price) return run;
  next.gold -= price;
  next.shop = makeShop(next, true);
  return next;
}

export function leaveShop(run: RunState) {
  return finishNode(structuredClone(run));
}

function upgradeRandomCard(run: RunState, count = 1) {
  for (let i = 0; i < count; i += 1) {
    const candidates = run.deck.filter((item) => !item.up && item.id !== "wound");
    if (!candidates.length) break;
    pick(run, candidates).up = true;
  }
}

function removeWeakestCard(run: RunState) {
  if (run.deck.length <= 5) return;
  const idx =
    run.deck.findIndex((c) => c.id === "wound") >= 0
      ? run.deck.findIndex((c) => c.id === "wound")
      : run.deck.findIndex((c) => c.id === "strike" || c.id === "scratch") >= 0
        ? run.deck.findIndex((c) => c.id === "strike" || c.id === "scratch")
        : 0;
  if (idx >= 0) run.deck.splice(idx, 1);
}

function grantRandomPotion(run: RunState) {
  const slot = run.potions.findIndex((item) => item == null);
  if (slot >= 0) run.potions[slot] = pick(run, POTIONS).id;
}

function grantRandomRelic(run: RunState) {
  const relic = unusedRelic(run);
  if (relic) gainRelic(run, relic);
  else run.gold += 40;
}

export function chooseEvent(run: RunState, choice: 0 | 1 | 2) {
  const next = structuredClone(run);
  const id = next.eventId;
  const rares = cardsFor(next.character).filter((item) => item.rarity === "rare");

  if (id === "alley") {
    if (choice === 0) { next.hp = Math.max(1, next.hp - 6); next.gold += 35; }
    else if (choice === 1) next.hp = Math.min(next.max, next.hp + 8);
    else grantRandomPotion(next);
  } else if (id === "film") {
    if (choice === 0) next.deck.push(makeCard(next, pick(next, cardsFor(next.character)).id));
    else if (choice === 1) next.gold += 22;
    else { next.hp = Math.max(1, next.hp - 4); upgradeRandomCard(next, 1); }
  } else if (id === "jar") {
    if (choice === 0) { next.hp = Math.min(next.max, next.hp + 12); next.deck.push(makeCard(next, "wound")); }
    else if (choice === 1) next.gold += 18;
    else removeWeakestCard(next);
  } else if (id === "cat") {
    if (choice === 0 && next.gold >= 25) { next.gold -= 25; next.hp = Math.min(next.max, next.hp + 14); }
    else if (choice === 1) next.gold += 10;
    else if (choice === 2 && next.gold >= 45) { next.gold -= 45; grantRandomRelic(next); }
  } else if (id === "neon") {
    if (choice === 0) upgradeRandomCard(next, 1);
    else if (choice === 1) { next.max += 5; next.hp += 5; }
    else { next.hp = Math.max(1, next.hp - 7); next.deck.push(makeCard(next, pick(next, rares).id)); }
  } else if (id === "debt") {
    if (choice === 0) { next.gold = Math.max(0, next.gold - 40); next.deck.push(makeCard(next, "focus")); }
    else if (choice === 1) { next.hp = Math.max(1, next.hp - 8); next.gold += 30; }
    else removeWeakestCard(next);
  } else if (id === "shrine") {
    if (choice === 0) grantRandomPotion(next);
    else if (choice === 1) next.hp = Math.min(next.max, next.hp + 10);
    else if (next.gold >= 20) { next.gold -= 20; upgradeRandomCard(next, 2); }
  } else if (id === "camera") {
    if (choice === 0) next.deck.push(makeCard(next, pick(next, rares).id));
    else if (choice === 1) next.gold += 35;
    else { next.hp = Math.max(1, next.hp - 6); grantRandomRelic(next); }
  } else if (id === "pawnshop") {
    if (choice === 0) { removeWeakestCard(next); next.gold += 40; }
    else if (choice === 1 && next.gold >= 55) { next.gold -= 55; grantRandomRelic(next); }
    else next.hp = Math.min(next.max, next.hp + 5);
  } else if (id === "clockmaker") {
    if (choice === 0) { upgradeRandomCard(next, 1); next.gold += 15; }
    else if (choice === 1) next.deck.push(makeCard(next, "reserve"));
    else next.hp = Math.min(next.max, next.hp + 10);
  } else if (id === "alleyDuel") {
    if (choice === 0) { next.hp = Math.max(1, next.hp - 9); grantRandomRelic(next); next.gold += 25; }
    else if (choice === 1) upgradeRandomCard(next, 1);
    else grantRandomPotion(next);
  } else if (id === "fortune") {
    if (choice === 0) { removeWeakestCard(next); next.hp = Math.min(next.max, next.hp + 6); }
    else if (choice === 1 && next.gold >= 30) { next.gold -= 30; next.deck.push(makeCard(next, pick(next, rares).id, true)); }
    else if (choice === 2 && next.gold >= 20) { next.gold -= 20; grantRandomPotion(next); next.max += 3; next.hp += 3; }
  } else if (id === "darkAltar") {
    if (choice === 0) { next.hp = Math.max(1, next.hp - 10); grantRandomRelic(next); }
    else if (choice === 1 && next.gold >= 35) { next.gold -= 35; next.max += 8; next.hp += 8; }
    else next.gold += 20;
  } else if (id === "lostBag") {
    if (choice === 0) { grantRandomPotion(next); next.hp = Math.min(next.max, next.hp + 5); }
    else if (choice === 1) next.gold += 40;
    else { next.deck.push(makeCard(next, pick(next, cardsFor(next.character)).id)); upgradeRandomCard(next, 1); }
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
  if (id === "cleanse") {
    next.combat.player.weak = 0;
    next.combat.player.vuln = 0;
    next.combat.player.poison = 0;
    gainBlock(next.combat, 8);
  }
  if (id === "catalystPot") {
    const enemy = next.combat.enemies[livingIndex(next.combat, enemyIndex)];
    if (enemy) enemy.poison *= 2;
  }
  if (id === "fury") {
    next.combat.player.strength += 3;
    drawCards(next, 2);
  }
  if (id === "armor") {
    next.combat.player.dex += 2;
    gainBlock(next.combat, 10);
  }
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
