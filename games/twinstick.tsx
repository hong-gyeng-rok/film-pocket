"use client";

import { useRef, useState } from "react";
import { INK, LCD, MID, SOFT } from "@/lib/dmg";
import { mulberry32 } from "@/lib/rng";
import { drawButtons, drawStick, useTwinStage, type TwinButton } from "@/lib/twin-controls";
import { useLatest } from "@/lib/use-latest";
import type { GameProps } from "@/lib/types";

const BUTTONS: TwinButton[] = [{ id: "dodge", nx: 0.86, ny: 0.8, label: "구르기" }];
const KEYS = { " ": "dodge", k: "dodge", j: "dodge" };

type Kind = "start" | "combat" | "shop" | "relic" | "boss";
type Room = { x: number; y: number; kind: Kind; cleared: boolean; enemies: Enemy[]; taken: boolean; offered: boolean };
type Enemy = { x: number; y: number; r: number; hp: number; max: number; cd: number; flash: number; boss?: boolean };
type Shot = { x: number; y: number; vx: number; vy: number; friendly: boolean; life: number; pierce: number; bounce: number; homing: number; dmg: number };
type Relic = "spread" | "pierce" | "homing" | "bounce";

const RELIC_NAME: Record<Relic, string> = { spread: "산탄", pierce: "관통", homing: "유도", bounce: "튕김" };

export function TwinStickGame({ paused, onScore }: GameProps) {
  const scoreRef = useLatest(onScore);
  const run = useRef(makeRun(1));
  const [shop, setShop] = useState<{ relics: Relic[]; owned: Record<Relic, number>; gold: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const shopRef = useRef<Relic[] | null>(null);

  const canvasRef = useTwinStage(paused || shop != null, { aim: true, buttons: BUTTONS, keys: KEYS }, ({ ctx, canvas, w, h, dt, input }) => {
    const world = run.current;
    if (!world.over && dt > 0 && !shopRef.current) {
      step(world, dt, input, w, h, (relics) => {
        shopRef.current = relics;
        setShop({ relics, owned: { ...world.relics }, gold: world.gold });
      }, (text) => setNote(text));
      const score = world.floor * 1000 + world.kills * 10 + world.gold;
      if (score !== world.sent) {
        world.sent = score;
        scoreRef.current(score);
      }
    }
    canvas.dataset.px = String(Math.round(world.x));
    canvas.dataset.firing = input.aiming ? "1" : "0";
    draw(ctx, world, w, h, input);
  });

  const buy = (relic: Relic | "heal") => {
    const world = run.current;
    if (relic === "heal") {
      if (world.gold < 10) return;
      world.gold -= 10;
      world.hp = Math.min(world.maxHp, world.hp + 30);
    } else {
      if (world.gold < 15) return;
      world.gold -= 15;
      world.relics[relic] += 1;
    }
    setShop((current) => current ? { ...current, owned: { ...world.relics }, gold: world.gold } : null);
  };

  return (
    <div className="relative h-full min-w-0">
      <canvas ref={canvasRef} className="game-canvas" />
      {shop ? (
        <div className="absolute inset-x-3 bottom-3 z-[5] flex flex-col gap-2">
          <p className="text-center text-sm font-black">골드 {shop.gold}</p>
          <button type="button" className="choice" onClick={() => buy("heal")}><span>회복 10골드</span><span>체력 +30</span></button>
          {shop.relics.map((relic) => (
            <button key={relic} type="button" className="choice" onClick={() => buy(relic)}>
              <span>{RELIC_NAME[relic]} 15골드</span>
              <span className="text-xs text-dim">보유 {shop.owned[relic]}</span>
            </button>
          ))}
          <button type="button" className="film-btn ghost" onClick={() => { run.current.room.taken = true; shopRef.current = null; setShop(null); }}>나가기</button>
        </div>
      ) : null}
      {note ? <p className="pointer-events-none absolute left-3 top-16 text-sm font-black">{note}</p> : null}
    </div>
  );
}

type Run = ReturnType<typeof makeRun>;

function makeRun(floor: number) {
  const rooms = generate(floor, Math.floor(Math.random() * 1e9));
  const start = rooms.find((room) => room.kind === "start") ?? rooms[0];
  return {
    floor, rooms, room: start, x: 180, y: 260, hp: 100, maxHp: 100, facing: 0,
    shots: [] as Shot[], fireCd: 0, dodge: 0, dodgeCd: 0, iframe: 0, shake: 0,
    gold: 0, kills: 0, sent: 0, over: false, win: false,
    relics: { spread: 0, pierce: 0, homing: 0, bounce: 0 } as Record<Relic, number>,
    floaters: [] as { x: number; y: number; text: string; life: number }[],
  };
}

function generate(floor: number, seed: number) {
  const rnd = mulberry32(seed + floor * 17);
  const rooms: Room[] = [{ x: 0, y: 0, kind: "start", cleared: true, enemies: [], taken: true, offered: true }];
  while (rooms.length < 8) {
    const from = rooms[Math.floor(rnd() * rooms.length)];
    const dir = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rnd() * 4)];
    const x = from.x + dir[0];
    const y = from.y + dir[1];
    if (rooms.some((room) => room.x === x && room.y === y)) continue;
    rooms.push({ x, y, kind: "combat", cleared: false, enemies: [], taken: false, offered: false });
  }
  const boss = rooms.slice().sort((a, b) => Math.abs(b.x) + Math.abs(b.y) - (Math.abs(a.x) + Math.abs(a.y)))[0];
  boss.kind = "boss";
  const others = rooms.filter((room) => room.kind === "combat");
  if (others[0]) others[0].kind = "shop";
  if (others[1]) others[1].kind = "relic";
  for (const room of rooms) {
    if (room.kind === "combat") room.enemies = spawnEnemies(3 + floor, rnd, false);
    if (room.kind === "boss") room.enemies = spawnEnemies(1, rnd, true);
  }
  return rooms;
}

function spawnEnemies(count: number, rnd: () => number, boss: boolean): Enemy[] {
  return Array.from({ length: boss ? 1 : count }, () => ({
    x: 70 + rnd() * 220,
    y: 80 + rnd() * 280,
    r: boss ? 20 : 10,
    hp: boss ? 90 : 14,
    max: boss ? 90 : 14,
    cd: 1,
    flash: 0,
    boss,
  }));
}

function step(world: Run, dt: number, input: { moveX: number; moveY: number; aimX: number; aimY: number; aiming: boolean; pressed: Record<string, boolean> }, w: number, h: number, openShop: (relics: Relic[]) => void, note: (text: string) => void) {
  const speed = world.dodge > 0 ? 250 : 120;
  world.x = Math.max(24, Math.min(w - 24, world.x + input.moveX * speed * dt));
  world.y = Math.max(36, Math.min(h - 36, world.y + input.moveY * speed * dt));
  if (world.dodge > 0) world.dodge -= dt;
  if (world.dodgeCd > 0) world.dodgeCd -= dt;
  if (world.iframe > 0) world.iframe -= dt;
  if (world.shake > 0) world.shake -= dt;
  if (input.moveX || input.moveY) world.facing = Math.atan2(input.moveY, input.moveX);
  if (input.pressed.dodge && world.dodgeCd <= 0) {
    world.dodge = 0.22;
    world.dodgeCd = 0.8;
    world.iframe = 0.22;
  }
  if (input.aiming) {
    world.facing = Math.atan2(input.aimY, input.aimX);
    world.fireCd -= dt;
    if (world.fireCd <= 0) {
      world.fireCd = Math.max(0.12, 0.22 - world.relics.spread * 0.01);
      fire(world, input.aimX, input.aimY);
    }
  }
  const room = world.room;
  for (const enemy of room.enemies) {
    enemy.flash = Math.max(0, enemy.flash - dt);
    const dx = world.x - enemy.x;
    const dy = world.y - enemy.y;
    const dist = Math.hypot(dx, dy) || 1;
    enemy.x += (dx / dist) * (enemy.boss ? 36 : 48) * dt;
    enemy.y += (dy / dist) * (enemy.boss ? 36 : 48) * dt;
    enemy.x = Math.max(30, Math.min(w - 30, enemy.x));
    enemy.y = Math.max(40, Math.min(h - 40, enemy.y));
    if (dist < enemy.r + 10 && world.iframe <= 0) hurt(world, enemy.boss ? 14 : 8);
    enemy.cd -= dt;
    if (enemy.cd <= 0) {
      enemy.cd = enemy.boss ? 1.4 : 2;
      const shots = enemy.boss ? 8 : 1;
      for (let i = 0; i < shots; i += 1) {
        const angle = Math.atan2(dy, dx) + (shots === 1 ? 0 : (Math.PI * 2 * i) / shots);
        world.shots.push({ x: enemy.x, y: enemy.y, vx: Math.cos(angle) * 130, vy: Math.sin(angle) * 130, friendly: false, life: 2, pierce: 1, bounce: 0, homing: 0, dmg: 8 });
      }
    }
  }
  for (const shot of world.shots) {
    if (shot.homing && shot.friendly) {
      const target = room.enemies[0];
      if (target) {
        const angle = Math.atan2(target.y - shot.y, target.x - shot.x);
        shot.vx += Math.cos(angle) * 80 * dt;
        shot.vy += Math.sin(angle) * 80 * dt;
      }
    }
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    shot.life -= dt;
    if (shot.bounce > 0 && (shot.x < 16 || shot.x > w - 16)) {
      shot.vx *= -1;
      shot.bounce -= 1;
    }
    if (shot.bounce > 0 && (shot.y < 16 || shot.y > h - 16)) {
      shot.vy *= -1;
      shot.bounce -= 1;
    }
    if (!shot.friendly && Math.hypot(shot.x - world.x, shot.y - world.y) < 12 && world.iframe <= 0) {
      hurt(world, shot.dmg);
      shot.life = 0;
    }
    if (shot.friendly) {
      for (const enemy of room.enemies) {
        if (shot.life <= 0) break;
        if (enemy.hp > 0 && Math.hypot(shot.x - enemy.x, shot.y - enemy.y) < enemy.r + 4) {
          enemy.hp -= shot.dmg;
          enemy.flash = 0.1;
          world.floaters.push({ x: enemy.x, y: enemy.y - 12, text: String(shot.dmg), life: 0.4 });
          shot.pierce -= 1;
          shove(shot, enemy.r + 6);
          if (shot.pierce <= 0) shot.life = 0;
          if (enemy.hp <= 0) {
            world.kills += 1;
            world.gold += enemy.boss ? 15 : 3;
          }
        }
      }
    }
  }
  world.shots = world.shots.filter((shot) => shot.life > 0);
  room.enemies = room.enemies.filter((enemy) => enemy.hp > 0);
  world.floaters.forEach((item) => { item.life -= dt; item.y -= 16 * dt; });
  world.floaters = world.floaters.filter((item) => item.life > 0);
  if (!room.cleared && room.enemies.length === 0 && room.kind !== "start") {
    room.cleared = true;
    if (room.kind === "boss") {
      if (world.floor >= 3) {
        world.over = true;
        world.win = true;
        note("탑을 비웠어요");
      } else note("다음 층 문이 열렸습니다");
    }
    if (room.kind === "shop" && !room.taken && !room.offered) {
      room.offered = true;
      openShop(pickRelics());
    }
    if (room.kind === "relic" && !room.taken) {
      const relic = pickRelics()[0];
      world.relics[relic] += 1;
      room.taken = true;
      note(`${RELIC_NAME[relic]}을 주웠습니다`);
    }
  }
  if (world.room.kind === "boss" && world.room.cleared && Math.hypot(world.x - w / 2, world.y - h / 2) < 26) {
    if (world.floor >= 3) {
      world.over = true;
      world.win = true;
    } else {
      const carried = { hp: world.hp, maxHp: world.maxHp, gold: world.gold, kills: world.kills, relics: world.relics };
      const fresh = makeRun(world.floor + 1);
      fresh.hp = carried.hp;
      fresh.maxHp = carried.maxHp;
      fresh.gold = carried.gold;
      fresh.kills = carried.kills;
      fresh.relics = carried.relics;
      Object.assign(world, fresh);
      return;
    }
  }
  tryDoor(world, w, h);
  if (world.hp <= 0) {
    world.hp = 0;
    world.over = true;
  }
}

function shove(shot: Shot, distance: number) {
  const mag = Math.hypot(shot.vx, shot.vy) || 1;
  shot.x += (shot.vx / mag) * distance;
  shot.y += (shot.vy / mag) * distance;
}

function fire(world: Run, ax: number, ay: number) {
  const mag = Math.hypot(ax, ay) || 1;
  const angles = [0];
  for (let i = 1; i <= world.relics.spread; i += 1) angles.push(i * 0.16, -i * 0.16);
  const base = Math.atan2(ay, ax);
  for (const offset of angles) {
    if (world.shots.length > 50) world.shots.shift();
    world.shots.push({
      x: world.x, y: world.y,
      vx: Math.cos(base + offset) * 280,
      vy: Math.sin(base + offset) * 280,
      friendly: true, life: 1.1,
      pierce: 1 + world.relics.pierce,
      bounce: world.relics.bounce,
      homing: world.relics.homing,
      dmg: 8,
    });
  }
  void mag;
}

function hurt(world: Run, amount: number) {
  world.hp -= amount;
  world.iframe = 0.45;
  world.shake = 0.16;
  world.floaters.push({ x: world.x, y: world.y - 18, text: `-${amount}`, life: 0.5 });
}

function tryDoor(world: Run, w: number, h: number) {
  if (!world.room.cleared && world.room.kind !== "start" && world.room.enemies.length) return;
  const doors: [number, number, number, number][] = [];
  if (world.x > w - 20 && Math.abs(world.y - h / 2) < 28) doors.push([1, 0, 28, h / 2]);
  if (world.x < 20 && Math.abs(world.y - h / 2) < 28) doors.push([-1, 0, w - 28, h / 2]);
  if (world.y < 28 && Math.abs(world.x - w / 2) < 28) doors.push([0, -1, w / 2, h - 40]);
  if (world.y > h - 20 && Math.abs(world.x - w / 2) < 28) doors.push([0, 1, w / 2, 40]);
  for (const [dx, dy, nx, ny] of doors) {
    const next = world.rooms.find((room) => room.x === world.room.x + dx && room.y === world.room.y + dy);
    if (!next) continue;
    world.room = next;
    world.x = nx;
    world.y = ny;
    world.shots = [];
    return;
  }
}

function pickRelics(): Relic[] {
  const all: Relic[] = ["spread", "pierce", "homing", "bounce"];
  return all.sort(() => Math.random() - 0.5).slice(0, 2);
}

function draw(ctx: CanvasRenderingContext2D, world: Run, w: number, h: number, input: { stick: { x: number; y: number; dx: number; dy: number; active: boolean } | null; aimStick: { x: number; y: number; dx: number; dy: number } | null; held: Record<string, boolean>; aiming: boolean }) {
  const ink = INK;
  const mid = MID;
  const soft = SOFT;
  const lcd = LCD;
  ctx.save();
  if (world.shake > 0) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
  ctx.fillStyle = lcd;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  drawDoor(ctx, w / 2, 10, world, 0, -1, ink, soft);
  drawDoor(ctx, w / 2, h - 10, world, 0, 1, ink, soft);
  drawDoor(ctx, 10, h / 2, world, -1, 0, ink, soft);
  drawDoor(ctx, w - 10, h / 2, world, 1, 0, ink, soft);
  for (const shot of world.shots) {
    if (shot.friendly) {
      ctx.fillStyle = ink;
      ctx.fillRect(shot.x - 3, shot.y - 3, 6, 6);
    } else {
      ctx.strokeStyle = ink;
      ctx.strokeRect(shot.x - 4, shot.y - 4, 8, 8);
    }
  }
  for (const enemy of world.room.enemies) {
    ctx.fillStyle = enemy.flash > 0 ? lcd : mid;
    ctx.strokeStyle = ink;
    ctx.lineWidth = enemy.boss ? 4 : 2;
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y, enemy.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (enemy.boss) ctx.strokeRect(enemy.x - enemy.r - 3, enemy.y - enemy.r - 3, enemy.r * 2 + 6, enemy.r * 2 + 6);
  }
  ctx.fillStyle = world.iframe > 0 ? soft : lcd;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(world.x, world.y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(world.x, world.y);
  ctx.lineTo(world.x + Math.cos(world.facing) * 16, world.y + Math.sin(world.facing) * 16);
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.font = "700 12px Galmuri11, sans-serif";
  ctx.textAlign = "center";
  for (const floater of world.floaters) ctx.fillText(floater.text, floater.x, floater.y);
  const cells = bounds(world.rooms);
  cells.forEach((room, index) => {
    const x = 12 + (room.x - cells.minX) * 8;
    const y = 12 + (room.y - cells.minY) * 8;
    ctx.fillStyle = room === world.room ? ink : room.cleared ? mid : soft;
    ctx.fillRect(x, y, 6, 6);
    void index;
  });
  ctx.restore();
  ctx.fillStyle = ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(`${world.floor}층  HP ${Math.ceil(world.hp)}  골드 ${world.gold}`, 12, h - 28);
  const relicText = (Object.keys(RELIC_NAME) as Relic[]).filter((id) => world.relics[id]).map((id) => `${RELIC_NAME[id]}${world.relics[id]}`).join(" ");
  if (relicText) ctx.fillText(relicText, 12, h - 46);
  if (world.room.kind === "boss" && world.room.cleared && world.floor < 3) {
    ctx.fillStyle = ink;
    ctx.fillRect(w / 2 - 10, h / 2 - 10, 20, 20);
  }
  if (world.win) center(ctx, w, h, "탑을 비웠어요", ink);
  if (world.hp <= 0) center(ctx, w, h, "쓰러졌어요", ink);
  drawStick(ctx, input.stick, 72, h - 120, ink, soft);
  if (input.aimStick) drawStick(ctx, input.aimStick, input.aimStick.x, input.aimStick.y, ink, mid);
  drawButtons(ctx, BUTTONS, input.held, w, h, ink, lcd, soft);
}

function drawDoor(ctx: CanvasRenderingContext2D, x: number, y: number, world: Run, dx: number, dy: number, ink: string, soft: string) {
  const open = world.rooms.some((room) => room.x === world.room.x + dx && room.y === world.room.y + dy);
  if (!open) return;
  ctx.fillStyle = world.room.cleared || world.room.kind === "start" ? soft : ink;
  ctx.fillRect(x - 10, y - 10, 20, 20);
}

function bounds(rooms: Room[]) {
  return {
    minX: Math.min(...rooms.map((room) => room.x)),
    minY: Math.min(...rooms.map((room) => room.y)),
    rooms,
    forEach(fn: (room: Room, index: number) => void) {
      rooms.forEach(fn);
    },
  };
}

function center(ctx: CanvasRenderingContext2D, w: number, h: number, text: string, ink: string) {
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.font = "700 28px Galmuri11, sans-serif";
  ctx.fillText(text, w / 2, h / 2);
}
