"use client";

import { useRef, useState } from "react";
import { INK, LCD, MID, SOFT } from "@/lib/dmg";
import { drawButtons, drawStick, useTwinStage, type TwinButton } from "@/lib/twin-controls";
import { useLatest } from "@/lib/use-latest";
import type { GameProps } from "@/lib/types";

const BUTTONS: TwinButton[] = [
  { id: "dash", nx: 0.7, ny: 0.78, label: "대시" },
  { id: "skill", nx: 0.88, ny: 0.56, label: "기술" },
];
const KEYS = { " ": "dash", j: "dash", f: "skill", k: "skill" };

type WeaponId = "knife" | "bow" | "zap" | "aura";
type PassiveId = "might" | "haste" | "speed" | "magnet" | "vital" | "pierce";
type EnemyKind = "grunt" | "brute" | "dart" | "spitter" | "boss";

type Enemy = { x: number; y: number; vx: number; vy: number; r: number; hp: number; max: number; kind: EnemyKind; flash: number; cd: number; boss?: boolean };
type Bullet = { x: number; y: number; vx: number; vy: number; r: number; friendly: boolean; life: number; pierce: number; dmg: number };
type Gem = { x: number; y: number; v: number };
type Floater = { x: number; y: number; text: string; life: number };
type Offer = { id: string; name: string; text: string };

const WEAPON_NAME: Record<WeaponId, string> = { knife: "단검", bow: "활", zap: "번개", aura: "파동" };
const PASSIVE_NAME: Record<PassiveId, string> = { might: "힘", haste: "신속", speed: "걸음", magnet: "자석", vital: "활력", pierce: "관통" };

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

export function SurvivorGame({ paused, onScore }: GameProps) {
  const scoreRef = useLatest(onScore);
  const world = useRef(makeWorld());
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [summary, setSummary] = useState({ level: 1, time: 0 });
  const [dead, setDead] = useState(false);
  const [won, setWon] = useState(false);
  const offersRef = useRef<Offer[] | null>(null);

  const canvasRef = useTwinStage(paused || offers != null, { aim: false, buttons: BUTTONS, keys: KEYS }, ({ ctx, canvas, w, h, dt, input }) => {
    const run = world.current;
    if (!run.over && dt > 0 && !offersRef.current) step(run, dt, input, () => {
      const next = rollOffers(run);
      offersRef.current = next;
      setSummary({ level: run.level, time: run.time });
      setOffers(next);
    }, (score) => scoreRef.current(score), (ending) => {
      setSummary({ level: run.level, time: run.time });
      if (ending === "dead") setDead(true);
      if (ending === "clear") setWon(true);
    });
    canvas.dataset.px = String(Math.round(run.x));
    canvas.dataset.dash = input.held.dash ? "1" : "0";
    draw(ctx, run, w, h, input);
  });

  const pick = (offer: Offer) => {
    applyOffer(world.current, offer.id);
    offersRef.current = null;
    setOffers(null);
  };

  return (
    <div className="relative h-full min-w-0">
      <canvas ref={canvasRef} className="game-canvas" />
      {offers ? (
        <div className="absolute inset-0 z-[5] flex flex-col justify-end gap-2 bg-[color-mix(in_srgb,var(--dmg-ink)_35%,transparent)] p-3">
          <p className="text-center text-sm font-black">레벨 {summary.level}</p>
          {offers.map((offer) => (
            <button key={offer.id} type="button" className="choice" onClick={() => pick(offer)}>
              <span className="font-black">{offer.name}</span>
              <span className="text-xs text-dim">{offer.text}</span>
            </button>
          ))}
        </div>
      ) : null}
      {dead || won ? (
        <div className="absolute inset-0 z-[5] grid place-items-center p-4">
          <div className="result-card">
            <h2 className="text-2xl font-black">{won ? "10분을 버텼어요" : "쓰러졌어요"}</h2>
            <p className="mt-2 text-sm">레벨 {summary.level} · {formatTime(summary.time)}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

type World = ReturnType<typeof makeWorld>;

function makeWorld() {
  return {
    x: 900, y: 900, hp: 80, maxHp: 80, facing: 0,
    time: 0, level: 1, xp: 0, need: 6, scoreSent: 0,
    weapons: [{ id: "knife" as WeaponId, level: 1, cd: 0, evolved: false }],
    passives: [] as { id: PassiveId; level: number }[],
    enemies: [] as Enemy[],
    bullets: [] as Bullet[],
    gems: [] as Gem[],
    floaters: [] as Floater[],
    spawn: 0.4, shake: 0, iframe: 0, dash: 0, dashCd: 0, skillCd: 0,
    over: false,
  };
}

function passive(world: World, id: PassiveId) {
  return world.passives.find((item) => item.id === id)?.level ?? 0;
}

function step(world: World, dt: number, input: { moveX: number; moveY: number; held: Record<string, boolean>; pressed: Record<string, boolean> }, onLevel: () => void, onScore: (score: number) => void, onEnd: (ending: "dead" | "clear") => void) {
  world.time += dt;
  const speed = 108 * (1 + 0.14 * passive(world, "speed"));
  const dash = world.dash > 0;
  world.x = clamp(world.x + input.moveX * (dash ? 280 : speed) * dt, 40, 1760);
  world.y = clamp(world.y + input.moveY * (dash ? 280 : speed) * dt, 40, 1760);
  if (input.moveX || input.moveY) world.facing = Math.atan2(input.moveY, input.moveX);
  if (world.dash > 0) world.dash -= dt;
  if (world.dashCd > 0) world.dashCd -= dt;
  if (world.iframe > 0) world.iframe -= dt;
  if (world.skillCd > 0) world.skillCd -= dt;
  if (world.shake > 0) world.shake -= dt;
  if (input.pressed.dash && world.dashCd <= 0) {
    world.dash = 0.16;
    world.dashCd = 1.15;
    world.iframe = 0.16;
  }
  if (input.pressed.skill && world.skillCd <= 0) {
    world.skillCd = Math.max(2.4, 6 - passive(world, "haste") * 0.4);
    castSkill(world);
  }
  weapons(world, dt);
  spawn(world, dt);
  enemies(world, dt);
  bullets(world, dt);
  gems(world, dt);
  world.floaters.forEach((item) => { item.y -= 18 * dt; item.life -= dt; });
  world.floaters = world.floaters.filter((item) => item.life > 0);
  if (world.xp >= world.need) {
    world.xp -= world.need;
    world.level += 1;
    world.need = 6 + world.level * 4;
    onLevel();
  }
  const score = Math.floor(world.time) + world.level * 15;
  if (score !== world.scoreSent) {
    world.scoreSent = score;
    onScore(score);
  }
  if (world.time >= 600) {
    world.over = true;
    onScore(score + 100);
    onEnd("clear");
  } else if (world.hp <= 0) {
    world.hp = 0;
    world.over = true;
    onEnd("dead");
  }
}

function weapons(world: World, dt: number) {
  const haste = 1 + passive(world, "haste") * 0.18;
  const might = 1 + passive(world, "might") * 0.25;
  for (const weapon of world.weapons) {
    weapon.cd -= dt * haste;
    if (weapon.cd > 0) continue;
    const target = nearest(world, world.x, world.y);
    if (weapon.id === "aura") {
      weapon.cd = 0.45;
      const radius = 30 + weapon.level * 10 + (weapon.evolved ? 20 : 0);
      for (const enemy of world.enemies) {
        if (Math.hypot(enemy.x - world.x, enemy.y - world.y) < radius + enemy.r) hurtEnemy(world, enemy, 4 * might * weapon.level);
      }
      continue;
    }
    if (!target && weapon.id !== "knife") {
      weapon.cd = 0.2;
      continue;
    }
    if (weapon.id === "knife") {
      weapon.cd = weapon.evolved ? 0.42 : 0.85;
      const count = weapon.level + (weapon.evolved ? 2 : 0);
      for (let i = 0; i < count; i += 1) {
        const angle = world.facing + (i - (count - 1) / 2) * 0.4;
        shoot(world, Math.cos(angle), Math.sin(angle), 240, 6 * might, 1 + passive(world, "pierce"));
      }
    } else if (weapon.id === "bow" && target) {
      weapon.cd = 1.05;
      const angle = Math.atan2(target.y - world.y, target.x - world.x);
      shoot(world, Math.cos(angle), Math.sin(angle), 300, 8 * might * weapon.level, (weapon.evolved ? 3 : 1) + passive(world, "pierce"));
    } else if (weapon.id === "zap" && target) {
      weapon.cd = weapon.evolved ? 0.7 : 1.35;
      let from = { x: world.x, y: world.y };
      let hops = weapon.level + (weapon.evolved ? 2 : 0);
      const used = new Set<Enemy>();
      while (hops > 0) {
        const next = world.enemies.filter((enemy) => !used.has(enemy)).sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0];
        if (!next || Math.hypot(next.x - from.x, next.y - from.y) > 180) break;
        hurtEnemy(world, next, 7 * might);
        used.add(next);
        from = next;
        hops -= 1;
      }
    }
  }
}

function shoot(world: World, dx: number, dy: number, speed: number, dmg: number, pierce: number) {
  if (world.bullets.length > 70) world.bullets.shift();
  world.bullets.push({ x: world.x, y: world.y, vx: dx * speed, vy: dy * speed, r: 4, friendly: true, life: 1.1, pierce, dmg });
}

function castSkill(world: World) {
  if (world.weapons.some((weapon) => weapon.id === "zap")) {
    for (const enemy of world.enemies) {
      if (Math.hypot(enemy.x - world.x, enemy.y - world.y) < 130) hurtEnemy(world, enemy, 18);
    }
    return;
  }
  for (let i = 0; i < 8; i += 1) {
    const angle = (Math.PI * 2 * i) / 8;
    shoot(world, Math.cos(angle), Math.sin(angle), 220, 10, 1);
  }
}

function spawn(world: World, dt: number) {
  world.spawn -= dt;
  const cap = world.time > 420 ? 42 : 28;
  if (world.spawn > 0 || world.enemies.length >= cap) return;
  world.spawn = Math.max(0.28, 1.35 - world.time / 520);
  const bossTime = Math.floor(world.time / 120);
  if (bossTime > 0 && !world.enemies.some((enemy) => enemy.boss) && world.time % 120 < dt + 0.05) {
    const angle = Math.random() * Math.PI * 2;
    world.enemies.push(enemyAt(world.x + Math.cos(angle) * 180, world.y + Math.sin(angle) * 180, "boss", world.time));
    return;
  }
  const angle = Math.random() * Math.PI * 2;
  const dist = 220 + Math.random() * 40;
  const roll = Math.random();
  const kind: EnemyKind = world.time > 80 && roll < 0.18 ? "spitter" : world.time > 40 && roll < 0.38 ? "brute" : roll < 0.55 ? "dart" : "grunt";
  world.enemies.push(enemyAt(world.x + Math.cos(angle) * dist, world.y + Math.sin(angle) * dist, kind, world.time));
}

function enemyAt(x: number, y: number, kind: EnemyKind, time: number): Enemy {
  const scale = 1 + time / 200;
  const base = kind === "boss" ? 120 : kind === "brute" ? 24 : kind === "spitter" ? 14 : kind === "dart" ? 8 : 10;
  const hp = base * scale;
  const r = kind === "boss" ? 22 : kind === "brute" ? 14 : kind === "spitter" ? 11 : 9;
  return { x, y, vx: 0, vy: 0, r, hp, max: hp, kind, flash: 0, cd: 1, boss: kind === "boss" };
}

function enemies(world: World, dt: number) {
  for (const enemy of world.enemies) {
    enemy.flash = Math.max(0, enemy.flash - dt);
    const dx = world.x - enemy.x;
    const dy = world.y - enemy.y;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = enemy.kind === "brute" ? 28 : enemy.kind === "dart" ? 78 : enemy.kind === "boss" ? 34 : enemy.kind === "spitter" ? 24 : 46;
    enemy.x += (dx / dist) * speed * dt;
    enemy.y += (dy / dist) * speed * dt;
    if (dist < enemy.r + 12 && world.iframe <= 0 && world.dash <= 0) hurtPlayer(world, enemy.kind === "boss" ? 16 : 8);
    enemy.cd -= dt;
    if ((enemy.kind === "spitter" || enemy.kind === "boss") && enemy.cd <= 0) {
      enemy.cd = enemy.kind === "boss" ? 1.5 : 2.2;
      const shots = enemy.kind === "boss" ? 10 : 1;
      for (let i = 0; i < shots; i += 1) {
        const angle = Math.atan2(dy, dx) + (shots === 1 ? 0 : (Math.PI * 2 * i) / shots);
        world.bullets.push({ x: enemy.x, y: enemy.y, vx: Math.cos(angle) * 120, vy: Math.sin(angle) * 120, r: 5, friendly: false, life: 3, pierce: 1, dmg: enemy.kind === "boss" ? 12 : 8 });
      }
    }
  }
  world.enemies = world.enemies.filter((enemy) => enemy.hp > 0);
}

function bullets(world: World, dt: number) {
  for (const bullet of world.bullets) {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.life -= dt;
    if (!bullet.friendly) {
      if (Math.hypot(bullet.x - world.x, bullet.y - world.y) < bullet.r + 10 && world.iframe <= 0 && world.dash <= 0) {
        hurtPlayer(world, bullet.dmg);
        bullet.life = 0;
      }
      continue;
    }
    for (const enemy of world.enemies) {
      if (bullet.life <= 0) break;
      if (enemy.hp > 0 && Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y) < bullet.r + enemy.r) {
        hurtEnemy(world, enemy, bullet.dmg);
        bullet.pierce -= 1;
        const mag = Math.hypot(bullet.vx, bullet.vy) || 1;
        bullet.x += (bullet.vx / mag) * (enemy.r + 8);
        bullet.y += (bullet.vy / mag) * (enemy.r + 8);
        if (bullet.pierce <= 0) bullet.life = 0;
      }
    }
  }
  world.bullets = world.bullets.filter((bullet) => bullet.life > 0);
}

function gems(world: World, dt: number) {
  const magnet = 42 + passive(world, "magnet") * 28;
  for (const gem of world.gems) {
    const dist = Math.hypot(gem.x - world.x, gem.y - world.y);
    if (dist < magnet) {
      gem.x += ((world.x - gem.x) / (dist || 1)) * 160 * dt;
      gem.y += ((world.y - gem.y) / (dist || 1)) * 160 * dt;
    }
    if (dist < 16) {
      world.xp += gem.v;
      gem.v = 0;
    }
  }
  world.gems = world.gems.filter((gem) => gem.v > 0).slice(-60);
}

function hurtPlayer(world: World, amount: number) {
  world.hp -= amount;
  world.iframe = 0.45;
  world.shake = 0.18;
  world.floaters.push({ x: world.x, y: world.y - 16, text: `-${Math.round(amount)}`, life: 0.6 });
}

function hurtEnemy(world: World, enemy: Enemy, amount: number) {
  enemy.hp -= amount;
  enemy.flash = 0.12;
  world.floaters.push({ x: enemy.x, y: enemy.y - enemy.r, text: String(Math.round(amount)), life: 0.45 });
  if (enemy.hp <= 0 && enemy.hp + amount > 0) world.gems.push({ x: enemy.x, y: enemy.y, v: enemy.boss ? 8 : enemy.kind === "brute" ? 3 : 1 });
}

function nearest(world: World, x: number, y: number) {
  let best: Enemy | null = null;
  let dist = 9999;
  for (const enemy of world.enemies) {
    const next = Math.hypot(enemy.x - x, enemy.y - y);
    if (next < dist) {
      dist = next;
      best = enemy;
    }
  }
  return best;
}

function rollOffers(world: World): Offer[] {
  const pool: Offer[] = [];
  const evolution = world.weapons.find((weapon) => !weapon.evolved && weapon.level >= 3 && (
    (weapon.id === "knife" && passive(world, "might") > 0) ||
    (weapon.id === "bow" && passive(world, "pierce") > 0) ||
    (weapon.id === "zap" && passive(world, "haste") > 0)
  ));
  if (evolution) pool.push({ id: `evo-${evolution.id}`, name: evolution.id === "knife" ? "회오리검" : evolution.id === "bow" ? "관통궁" : "폭풍번개", text: "무기가 진화합니다" });
  (Object.keys(WEAPON_NAME) as WeaponId[]).forEach((id) => {
    const owned = world.weapons.find((weapon) => weapon.id === id);
    if (!owned) pool.push({ id: `w-${id}`, name: WEAPON_NAME[id], text: "새 무기" });
    else if (owned.level < 5) pool.push({ id: `w-${id}`, name: `${WEAPON_NAME[id]} +`, text: `레벨 ${owned.level + 1}` });
  });
  (Object.keys(PASSIVE_NAME) as PassiveId[]).forEach((id) => {
    const owned = passive(world, id);
    if (owned < 4) pool.push({ id: `p-${id}`, name: PASSIVE_NAME[id], text: owned ? `강화 ${owned + 1}` : "패시브" });
  });
  const picks: Offer[] = [];
  const bag = pool.slice();
  while (picks.length < 3 && bag.length) {
    const index = Math.floor(Math.random() * bag.length);
    picks.push(bag.splice(index, 1)[0]);
  }
  if (!picks.length) picks.push({ id: "heal", name: "회복", text: "체력을 회복합니다" });
  return picks;
}

function applyOffer(world: World, id: string) {
  if (id === "heal") {
    world.hp = Math.min(world.maxHp, world.hp + 30);
    return;
  }
  if (id.startsWith("evo-")) {
    const weapon = world.weapons.find((item) => item.id === id.slice(4));
    if (weapon) weapon.evolved = true;
    return;
  }
  if (id.startsWith("w-")) {
    const weaponId = id.slice(2) as WeaponId;
    const owned = world.weapons.find((item) => item.id === weaponId);
    if (owned) owned.level += 1;
    else world.weapons.push({ id: weaponId, level: 1, cd: 0, evolved: false });
    return;
  }
  if (id.startsWith("p-")) {
    const passiveId = id.slice(2) as PassiveId;
    const owned = world.passives.find((item) => item.id === passiveId);
    if (owned) owned.level += 1;
    else world.passives.push({ id: passiveId, level: 1 });
    if (passiveId === "vital") {
      world.maxHp += 15;
      world.hp += 15;
    }
  }
}

function draw(ctx: CanvasRenderingContext2D, world: World, w: number, h: number, input: { stick: { x: number; y: number; dx: number; dy: number; active: boolean } | null; held: Record<string, boolean> }) {
  const ink = INK;
  const mid = MID;
  const soft = SOFT;
  const lcd = LCD;
  const camX = world.x - w / 2 + (world.shake > 0 ? (Math.random() - 0.5) * 8 : 0);
  const camY = world.y - h / 2 + (world.shake > 0 ? (Math.random() - 0.5) * 8 : 0);
  ctx.fillStyle = lcd;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(-camX, -camY);
  ctx.strokeStyle = soft;
  ctx.lineWidth = 1;
  for (let x = 0; x < 1800; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 1800);
    ctx.stroke();
  }
  for (const gem of world.gems) diamond(ctx, gem.x, gem.y, 5, soft, ink);
  for (const bullet of world.bullets) {
    if (bullet.friendly) {
      ctx.fillStyle = ink;
      ctx.fillRect(bullet.x - 3, bullet.y - 3, 6, 6);
    } else diamond(ctx, bullet.x, bullet.y, 6, lcd, ink);
  }
  for (const enemy of world.enemies) {
    ctx.fillStyle = enemy.flash > 0 ? lcd : mid;
    ctx.strokeStyle = ink;
    ctx.lineWidth = enemy.boss ? 4 : 2;
    if (enemy.kind === "brute" || enemy.kind === "boss") {
      ctx.fillRect(enemy.x - enemy.r, enemy.y - enemy.r, enemy.r * 2, enemy.r * 2);
      ctx.strokeRect(enemy.x - enemy.r, enemy.y - enemy.r, enemy.r * 2, enemy.r * 2);
    } else if (enemy.kind === "dart") {
      ctx.beginPath();
      ctx.moveTo(enemy.x, enemy.y - enemy.r);
      ctx.lineTo(enemy.x + enemy.r, enemy.y + enemy.r);
      ctx.lineTo(enemy.x - enemy.r, enemy.y + enemy.r);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, enemy.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.fillStyle = world.iframe > 0 ? soft : lcd;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(world.x, world.y, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = ink;
  ctx.beginPath();
  ctx.moveTo(world.x, world.y);
  ctx.lineTo(world.x + Math.cos(world.facing) * 16, world.y + Math.sin(world.facing) * 16);
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.font = "700 12px Galmuri11, sans-serif";
  ctx.textAlign = "center";
  for (const floater of world.floaters) ctx.fillText(floater.text, floater.x, floater.y);
  ctx.restore();
  ctx.fillStyle = ink;
  ctx.fillRect(12, 12, 100, 8);
  ctx.fillStyle = lcd;
  ctx.fillRect(14, 14, 96 * clamp(world.hp / world.maxHp, 0, 1), 4);
  ctx.fillStyle = ink;
  ctx.font = "700 13px Galmuri11, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(`${formatTime(world.time)}  Lv${world.level}`, 12, 26);
  ctx.fillText(world.weapons.map((weapon) => `${WEAPON_NAME[weapon.id]}${weapon.evolved ? "*" : weapon.level}`).join(" "), 12, 44);
  const cool = [world.dashCd > 0 ? `대시 ${world.dashCd.toFixed(1)}` : "", world.skillCd > 0 ? `기술 ${world.skillCd.toFixed(1)}` : ""].filter(Boolean).join("  ");
  if (cool) ctx.fillText(cool, 12, 62);
  drawStick(ctx, input.stick, 78, h - 96, ink, soft);
  drawButtons(ctx, BUTTONS, input.held, w, h, ink, lcd, soft);
}

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke: string) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function formatTime(time: number) {
  const seconds = Math.floor(time);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
