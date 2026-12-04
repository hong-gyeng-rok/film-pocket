"use client";

import { useRef } from "react";
import { INK, LCD, MID, SOFT } from "@/lib/dmg";
import { drawButtons, drawStick, useTwinStage, type TwinButton } from "@/lib/twin-controls";
import { readBlob, writeBlob } from "@/lib/storage";
import { useLatest } from "@/lib/use-latest";
import type { GameProps } from "@/lib/types";

const BUTTONS: TwinButton[] = [
  { id: "attack", nx: 0.84, ny: 0.7, label: "검" },
  { id: "dodge", nx: 0.66, ny: 0.84, label: "구르기" },
  { id: "item", nx: 0.9, ny: 0.48, label: "폭탄" },
];
const KEYS = { " ": "attack", j: "attack", k: "dodge", e: "item", f: "item" };

type Dir = "n" | "e" | "s" | "w";
type Kind = "slime" | "archer" | "knight" | "boss";
type Enemy = { x: number; y: number; kind: Kind; hp: number; cd: number; wind: number; flash: number; vx: number; vy: number; r: number; swung: boolean };
type RoomDef = { id: number; name: string; doors: Partial<Record<Dir, number>>; enemies: Kind[]; chest?: "key" | "bomb" | "heart"; crack?: Dir; lock?: Dir };

const ROOMS: RoomDef[] = [
  { id: 0, name: "입구", doors: { e: 1 }, enemies: [] },
  { id: 1, name: "이끼 홀", doors: { w: 0, e: 2, s: 4 }, enemies: ["slime", "slime"] },
  { id: 2, name: "기둥 회랑", doors: { w: 1, e: 3, n: 8 }, enemies: ["archer", "slime"], chest: "bomb", crack: "n" },
  { id: 3, name: "열쇠 방", doors: { w: 2 }, enemies: ["slime", "archer"], chest: "key" },
  { id: 4, name: "아래 복도", doors: { n: 1, e: 5 }, enemies: ["knight"] },
  { id: 5, name: "기사 문", doors: { w: 4, e: 6 }, enemies: ["archer", "knight"], lock: "e" },
  { id: 6, name: "심장 샘", doors: { w: 5, s: 7 }, enemies: [], chest: "heart" },
  { id: 7, name: "긴 홀", doors: { n: 6, e: 9 }, enemies: ["knight", "knight"] },
  { id: 8, name: "갈라진 창고", doors: { s: 2 }, enemies: [] },
  { id: 9, name: "왕좌", doors: { w: 7 }, enemies: ["boss"] },
];

type Save = {
  v: 1;
  room: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  keys: number;
  bombs: number;
  cracked: boolean;
  unlocked: boolean;
  got: Record<string, boolean>;
  cleared: number[];
  facing: number;
  bossDead: boolean;
};

type Live = Save & { enemies: Enemy[]; swing: number; swingHit: boolean; dodge: number; dodgeCd: number; iframe: number; shake: number; bomb: { x: number; y: number; t: number } | null; floaters: { x: number; y: number; text: string; life: number }[]; attackCd: number };

const OPP: Record<Dir, Dir> = { n: "s", e: "w", s: "n", w: "e" };

function fresh(): Live {
  return {
    v: 1, room: 0, x: 80, y: 200, hp: 3, maxHp: 3, keys: 0, bombs: 0,
    cracked: false, unlocked: false, got: {}, cleared: [], facing: 0, bossDead: false,
    enemies: [], swing: 0, swingHit: false, dodge: 0, dodgeCd: 0, iframe: 0, shake: 0,
    bomb: null, floaters: [], attackCd: 0,
  };
}

function load(): Live {
  const saved = readBlob<Save>("quest");
  const live = fresh();
  if (saved?.v === 1) Object.assign(live, saved, { enemies: [], swing: 0, swingHit: false, dodge: 0, dodgeCd: 0, iframe: 0, shake: 0, bomb: null, floaters: [], attackCd: 0 });
  if (live.hp <= 0) {
    live.hp = live.maxHp;
    live.x = 80;
    live.y = 200;
  }
  if (!live.cleared.includes(live.room)) live.enemies = spawn(ROOMS[live.room]);
  return live;
}

function spawn(room: RoomDef): Enemy[] {
  return room.enemies.map((kind, index) => ({
    x: 90 + (index % 3) * 70,
    y: 120 + Math.floor(index / 3) * 80,
    kind, hp: kind === "boss" ? 16 : kind === "knight" ? 4 : 2,
    cd: 0.6, wind: 0, flash: 0, vx: 0, vy: 0, r: kind === "boss" ? 18 : 11, swung: false,
  }));
}

export function QuestGame({ paused, onScore }: GameProps) {
  const scoreRef = useLatest(onScore);
  const world = useRef<Live | null>(null);
  if (world.current == null) world.current = load();
  const note = useRef("");

  const canvasRef = useTwinStage(paused, { aim: false, buttons: BUTTONS, keys: KEYS }, ({ ctx, canvas, w, h, dt, input }) => {
    const run = world.current;
    if (!run) return;
    if (dt > 0 && !run.bossDead && run.hp > 0) step(run, dt, input, w, h, note);
    canvas.dataset.px = String(Math.round(run.x));
    canvas.dataset.attack = input.held.attack ? "1" : "0";
    draw(ctx, run, w, h, input, note.current);
    if (run.bossDead) scoreRef.current(100 + run.hp);
    else scoreRef.current(run.cleared.length);
  });

  return (
    <div className="relative h-full min-w-0">
      <canvas ref={canvasRef} className="game-canvas" />
      <button type="button" className="film-btn ghost absolute right-2 top-2 z-[4]" onClick={() => { writeBlob("quest", null); world.current = fresh(); note.current = "새 던전"; }}>
        새 던전
      </button>
    </div>
  );
}

function step(run: Live, dt: number, input: { moveX: number; moveY: number; pressed: Record<string, boolean> }, w: number, h: number, note: { current: string }) {
  const speed = run.dodge > 0 ? 210 : 100;
  const room = ROOMS[run.room];
  const lockedIn = run.enemies.length > 0;
  let mx = input.moveX;
  let my = input.moveY;
  if (Math.abs(mx) > Math.abs(my)) my = 0;
  else mx = 0;
  if (mx || my) run.facing = Math.atan2(my, mx);
  run.x = Math.max(22, Math.min(w - 22, run.x + mx * speed * dt));
  run.y = Math.max(28, Math.min(h - 28, run.y + my * speed * dt));
  if (run.dodge > 0) run.dodge -= dt;
  if (run.dodgeCd > 0) run.dodgeCd -= dt;
  if (run.iframe > 0) run.iframe -= dt;
  if (run.shake > 0) run.shake -= dt;
  if (run.attackCd > 0) run.attackCd -= dt;
  if (run.swing > 0) {
    run.swing -= dt;
    for (const enemy of run.enemies) {
      if (enemy.swung) continue;
      const dx = enemy.x - run.x;
      const dy = enemy.y - run.y;
      if (Math.hypot(dx, dy) < 36 && Math.cos(run.facing) * dx + Math.sin(run.facing) * dy > 0) {
        hitEnemy(run, enemy, 1);
        enemy.swung = true;
      }
    }
  }
  if (input.pressed.attack && run.attackCd <= 0) {
    run.swing = 0.18;
    run.swingHit = false;
    for (const enemy of run.enemies) enemy.swung = false;
    run.attackCd = 0.32;
  }
  if (input.pressed.dodge && run.dodgeCd <= 0) {
    run.dodge = 0.18;
    run.dodgeCd = 0.7;
    run.iframe = 0.18;
  }
  if (input.pressed.item && run.bombs > 0 && !run.bomb) {
    run.bombs -= 1;
    run.bomb = { x: run.x, y: run.y, t: 0.7 };
    persist(run);
  }
  if (run.bomb) {
    run.bomb.t -= dt;
    if (run.bomb.t <= 0) {
      const bomb = run.bomb;
      run.bomb = null;
      run.shake = 0.2;
      for (const enemy of run.enemies) {
        if (Math.hypot(enemy.x - bomb.x, enemy.y - bomb.y) < 52) hitEnemy(run, enemy, 3);
      }
      if (room.crack === "n" && bomb.y < 70) {
        run.cracked = true;
        note.current = "벽이 무너졌어요";
        persist(run);
      }
    }
  }
  for (const enemy of run.enemies) {
    enemy.flash = Math.max(0, enemy.flash - dt);
    enemy.cd -= dt;
    const dx = run.x - enemy.x;
    const dy = run.y - enemy.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (enemy.kind === "slime" && enemy.cd <= 0) {
      enemy.cd = 0.7;
      enemy.x += (dx / dist) * 26;
      enemy.y += (dy / dist) * 26;
    }
    if (enemy.kind === "archer" || enemy.kind === "boss") {
      if (enemy.wind > 0) {
        enemy.wind -= dt;
        if (enemy.wind <= 0 && dist < 240) {
          if (Math.hypot(dx, dy) < (enemy.kind === "boss" ? 70 : 16) && run.iframe <= 0 && enemy.kind === "boss") hurt(run);
          if (enemy.kind === "archer" && run.iframe <= 0 && dist < 200) hurt(run);
        }
      } else if (enemy.cd <= 0) {
        enemy.cd = enemy.kind === "boss" ? 1.6 : 2.1;
        enemy.wind = 0.55;
      }
    }
    if (enemy.kind === "knight") {
      if (enemy.wind > 0) {
        enemy.wind -= dt;
        enemy.x += enemy.vx * dt;
        enemy.y += enemy.vy * dt;
        if (Math.hypot(enemy.x - run.x, enemy.y - run.y) < enemy.r + 10 && run.iframe <= 0) hurt(run);
      } else if (enemy.cd <= 0) {
        enemy.cd = 1.8;
        enemy.wind = 0.45;
        enemy.vx = (dx / dist) * 180;
        enemy.vy = (dy / dist) * 180;
      }
    }
    enemy.x = Math.max(24, Math.min(w - 24, enemy.x));
    enemy.y = Math.max(30, Math.min(h - 30, enemy.y));
    if (enemy.kind === "slime" && Math.hypot(enemy.x - run.x, enemy.y - run.y) < enemy.r + 8 && run.iframe <= 0) hurt(run);
  }
  run.enemies = run.enemies.filter((enemy) => enemy.hp > 0);
  run.floaters.forEach((item) => { item.life -= dt; item.y -= 14 * dt; });
  run.floaters = run.floaters.filter((item) => item.life > 0);
  if (!run.enemies.length && !run.cleared.includes(run.room)) {
    run.cleared = [...run.cleared, run.room];
    if (room.chest === "key" && !run.got.key) {
      run.got.key = true;
      run.keys += 1;
      note.current = "열쇠를 찾았어요";
    }
    if (room.chest === "bomb" && !run.got.bomb) {
      run.got.bomb = true;
      run.bombs += 3;
      note.current = "폭탄 3개";
    }
    if (room.chest === "heart" && !run.got.heart) {
      run.got.heart = true;
      run.maxHp += 2;
      run.hp = run.maxHp;
      note.current = "심장이 늘었어요";
    }
    if (room.enemies.includes("boss")) {
      run.bossDead = true;
      note.current = "보스를 쓰러뜨렸어요";
    }
    persist(run);
  }
  if (lockedIn) return;
  const door = doorAt(run, w, h);
  if (!door) return;
  if (door === "n" && room.crack === "n" && !run.cracked) {
    note.current = "금이 간 벽. 폭탄이 필요해요";
    return;
  }
  if (door === room.lock && !run.unlocked) {
    if (run.keys <= 0) {
      note.current = "잠긴 문";
      return;
    }
    run.keys -= 1;
    run.unlocked = true;
    note.current = "문을 열었어요";
  }
  const nextId = room.doors[door];
  if (nextId == null) return;
  run.room = nextId;
  const back = OPP[door];
  run.x = back === "w" ? w - 36 : back === "e" ? 36 : w / 2;
  run.y = back === "n" ? h - 40 : back === "s" ? 40 : h / 2;
  run.enemies = run.cleared.includes(nextId) ? [] : spawn(ROOMS[nextId]);
  note.current = ROOMS[nextId].name;
  persist(run);
}

function doorAt(run: Live, w: number, h: number): Dir | null {
  if (run.y < 34 && Math.abs(run.x - w / 2) < 26) return "n";
  if (run.y > h - 34 && Math.abs(run.x - w / 2) < 26) return "s";
  if (run.x < 28 && Math.abs(run.y - h / 2) < 26) return "w";
  if (run.x > w - 28 && Math.abs(run.y - h / 2) < 26) return "e";
  return null;
}

function hitEnemy(run: Live, enemy: Enemy, amount: number) {
  enemy.hp -= amount;
  enemy.flash = 0.12;
  run.floaters.push({ x: enemy.x, y: enemy.y - 16, text: String(amount), life: 0.45 });
  run.shake = 0.08;
}

function hurt(run: Live) {
  if (run.iframe > 0 || run.hp <= 0) return;
  run.hp -= 1;
  run.iframe = 0.7;
  run.shake = 0.2;
  run.floaters.push({ x: run.x, y: run.y - 18, text: "-1", life: 0.5 });
  if (run.hp > 0) persist(run);
}

function persist(run: Live) {
  const { enemies, swing, swingHit, dodge, dodgeCd, iframe, shake, bomb, floaters, attackCd, ...save } = run;
  void enemies; void swing; void swingHit; void dodge; void dodgeCd; void iframe; void shake; void bomb; void floaters; void attackCd;
  writeBlob("quest", save);
}

function draw(ctx: CanvasRenderingContext2D, run: Live, w: number, h: number, input: { stick: { x: number; y: number; dx: number; dy: number; active: boolean } | null; held: Record<string, boolean> }, message: string) {
  const ink = INK;
  const mid = MID;
  const soft = SOFT;
  const lcd = LCD;
  const room = ROOMS[run.room];
  ctx.save();
  if (run.shake > 0) ctx.translate((Math.random() - 0.5) * 7, 0);
  ctx.fillStyle = lcd;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 18, w - 20, h - 36);
  (Object.keys(room.doors) as Dir[]).forEach((dir) => {
    const blocked = (dir === "n" && room.crack === "n" && !run.cracked) || (dir === room.lock && !run.unlocked);
    ctx.fillStyle = blocked ? ink : soft;
    const pos = dir === "n" ? [w / 2 - 16, 12] : dir === "s" ? [w / 2 - 16, h - 24] : dir === "w" ? [8, h / 2 - 16] : [w - 22, h / 2 - 16];
    ctx.fillRect(pos[0], pos[1], dir === "n" || dir === "s" ? 32 : 14, dir === "n" || dir === "s" ? 14 : 32);
  });
  for (const enemy of run.enemies) {
    if (enemy.wind > 0 && (enemy.kind === "archer" || enemy.kind === "boss" || enemy.kind === "knight")) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, enemy.r + 16 * (1 - enemy.wind), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = enemy.flash > 0 ? lcd : mid;
    ctx.strokeStyle = ink;
    ctx.lineWidth = enemy.kind === "boss" ? 4 : 2;
    if (enemy.kind === "knight" || enemy.kind === "boss") {
      ctx.fillRect(enemy.x - enemy.r, enemy.y - enemy.r, enemy.r * 2, enemy.r * 2);
      ctx.strokeRect(enemy.x - enemy.r, enemy.y - enemy.r, enemy.r * 2, enemy.r * 2);
    } else if (enemy.kind === "archer") {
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
  if (run.bomb) {
    ctx.fillStyle = ink;
    ctx.fillRect(run.bomb.x - 5, run.bomb.y - 5, 10, 10);
  }
  if (run.swing > 0) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(run.x, run.y, 28, run.facing - 0.8, run.facing + 0.8);
    ctx.stroke();
  }
  ctx.fillStyle = run.iframe > 0 ? soft : lcd;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(run.x, run.y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.font = "700 12px Galmuri11, sans-serif";
  ctx.textAlign = "center";
  for (const floater of run.floaters) ctx.fillText(floater.text, floater.x, floater.y);
  ctx.restore();
  ctx.fillStyle = ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = "700 13px Galmuri11, sans-serif";
  ctx.fillText(`${room.name}  하트 ${run.hp}/${run.maxHp}  열쇠 ${run.keys}  폭탄 ${run.bombs}`, 12, 28);
  if (message) ctx.fillText(message, 12, 46);
  if (run.bossDead) {
    ctx.textAlign = "center";
    ctx.font = "700 28px Galmuri11, sans-serif";
    ctx.fillText("던전을 비웠어요", w / 2, h / 2);
  }
  if (run.hp <= 0) {
    ctx.textAlign = "center";
    ctx.font = "700 28px Galmuri11, sans-serif";
    ctx.fillText("쓰러졌어요", w / 2, h / 2);
  }
  drawStick(ctx, input.stick, 74, h - 110, ink, soft);
  drawButtons(ctx, BUTTONS, input.held, w, h, ink, lcd, soft);
}
