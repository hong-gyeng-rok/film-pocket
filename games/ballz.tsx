"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { clamp } from "@/lib/rng";
import { INK, LCD, MID, pixelSquare } from "@/lib/dmg";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type Block = { c: number; r: number; hp: number };
type Pickup = { c: number; r: number };
type Ball = { x: number; y: number; vx: number; vy: number; live: boolean };
type World = {
  phase: "aim" | "fly";
  sx: number;
  count: number;
  turn: number;
  blocks: Block[];
  picks: Pickup[];
  balls: Ball[];
  queue: number;
  launch: number;
  dirx: number;
  diry: number;
  aiming: boolean;
  flyTime: number;
  backX: number | null;
  got: number;
  score: number;
  dead: boolean;
  reported: boolean;
  started: boolean;
};

const COLS = 6;
const ROWS = 7;

function spawnRow(world: World) {
  const open = Array.from({ length: COLS }, (_, index) => index);
  for (let i = open.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = open[i];
    open[i] = open[j];
    open[j] = tmp;
  }
  const n = 2 + (world.turn % 3);
  const use = open.slice(0, n);
  if (Math.random() < 0.45 && use.length) {
    world.picks.push({ c: use.pop() ?? 0, r: 0 });
  }
  for (const c of use) world.blocks.push({ c, r: 0, hp: world.turn });
}

function hitRect(ball: Ball, x: number, y: number, s: number, radius: number) {
  const closestX = clamp(ball.x, x, x + s);
  const closestY = clamp(ball.y, y, y + s);
  let nx = ball.x - closestX;
  let ny = ball.y - closestY;
  const dist = Math.hypot(nx, ny);
  if (dist > radius) return false;
  if (dist === 0) {
    if (Math.abs(ball.vx) > Math.abs(ball.vy)) {
      nx = ball.vx > 0 ? -1 : 1;
      ny = 0;
    } else {
      nx = 0;
      ny = ball.vy > 0 ? -1 : 1;
    }
  } else {
    nx /= dist;
    ny /= dist;
  }
  ball.x += nx * (radius - dist + 0.8);
  ball.y += ny * (radius - dist + 0.8);
  const dot = ball.vx * nx + ball.vy * ny;
  if (dot < 0) {
    ball.vx -= 2 * dot * nx;
    ball.vy -= 2 * dot * ny;
  }
  return true;
}

export function BallzGame({ paused, onScore, onRestart }: GameProps) {
  const worldRef = useRef<World | null>(null);
  const scoreRef = useLatest(onScore);
  const [ui, setUi] = useState({ score: 0, dead: false, started: false });

  const canvasRef = useGameCanvas(paused, ({ ctx, w, h, dt, running, input }) => {
    let world = worldRef.current;
    if (!world) {
      world = {
        phase: "aim",
        sx: w / 2,
        count: 1,
        turn: 1,
        blocks: [],
        picks: [],
        balls: [],
        queue: 0,
        launch: 0,
        dirx: 0,
        diry: -1,
        aiming: false,
        flyTime: 0,
        backX: null,
        got: 0,
        score: 0,
        dead: false,
        reported: false,
        started: false,
      };
      spawnRow(world);
      worldRef.current = world;
    }
    const cell = (w - 16) / COLS;
    const speed = cell * 8.5;
    const radius = 5;
    const originY = h - 28;

    if (running && !world.dead) {
      if (world.phase === "aim") {
        if (input.pressed) {
          world.aiming = true;
          world.started = true;
        }
        if (world.aiming && (input.down || input.released)) {
          const vx = input.x - world.sx;
          let vy = input.y - originY;
          if (vy > -12) vy = -12;
          const len = Math.hypot(vx, vy) || 1;
          world.dirx = vx / len;
          world.diry = vy / len;
        }
        if (world.aiming && input.released) {
          world.phase = "fly";
          world.flyTime = 0;
          world.queue = world.count;
          world.launch = 0;
          world.backX = null;
          world.balls = [];
          world.aiming = false;
          world.got = 0;
          fx("tap");
        }
      } else {
        world.flyTime += dt;
        if (world.flyTime > 9) {
          for (const ball of world.balls) ball.live = false;
          world.queue = 0;
        }
        world.launch -= dt;
        if (world.queue > 0 && world.launch <= 0) {
          world.balls.push({
            x: world.sx,
            y: originY,
            vx: world.dirx * speed,
            vy: world.diry * speed,
            live: true,
          });
          world.queue -= 1;
          world.launch = 0.08;
        }
        const steps = 2;
        for (let step = 0; step < steps; step += 1) {
          for (const ball of world.balls) {
            if (!ball.live) continue;
            ball.x += (ball.vx * dt) / steps;
            ball.y += (ball.vy * dt) / steps;
            if (ball.x < radius + 4) {
              ball.x = radius + 4;
              ball.vx = Math.abs(ball.vx);
            }
            if (ball.x > w - radius - 4) {
              ball.x = w - radius - 4;
              ball.vx = -Math.abs(ball.vx);
            }
            if (ball.y < radius + 48) {
              ball.y = radius + 48;
              ball.vy = Math.abs(ball.vy);
            }
            for (let i = world.blocks.length - 1; i >= 0; i -= 1) {
              const block = world.blocks[i];
              const x = 8 + block.c * cell + 3;
              const y = 64 + block.r * cell + 3;
              const s = cell - 6;
              if (!hitRect(ball, x, y, s, radius)) continue;
              block.hp -= 1;
              fx("hit");
              if (block.hp <= 0) {
                world.blocks.splice(i, 1);
                world.score += 1;
                scoreRef.current(world.score);
                setUi({ score: world.score, dead: false, started: true });
              }
              break;
            }
            for (let i = world.picks.length - 1; i >= 0; i -= 1) {
              const pick = world.picks[i];
              const x = 8 + pick.c * cell + cell * 0.28;
              const y = 64 + pick.r * cell + cell * 0.28;
              const s = cell * 0.44;
              if (!hitRect(ball, x, y, s, radius)) continue;
              world.picks.splice(i, 1);
              world.got += 1;
              fx("score");
              break;
            }
            const sp = Math.hypot(ball.vx, ball.vy) || 1;
            ball.vx = (ball.vx / sp) * speed;
            ball.vy = (ball.vy / sp) * speed;
            if (ball.y > h + 12) {
              ball.live = false;
              if (world.backX == null) world.backX = clamp(ball.x, 18, w - 18);
            }
          }
        }
        const flying = world.balls.some((ball) => ball.live);
        if (world.queue <= 0 && !flying) {
          if (world.backX != null) world.sx = world.backX;
          world.count += world.got;
          for (const block of world.blocks) block.r += 1;
          for (const pick of world.picks) pick.r += 1;
          if (world.blocks.some((block) => block.r >= ROWS)) world.dead = true;
          world.blocks = world.blocks.filter((block) => block.r < ROWS);
          world.picks = world.picks.filter((pick) => pick.r < ROWS);
          if (!world.dead) {
            world.turn += 1;
            spawnRow(world);
            world.phase = "aim";
            world.balls = [];
          }
        }
      }
      if (world.dead && !world.reported) {
        world.reported = true;
        fx("fail");
        setUi({ score: world.score, dead: true, started: true });
      }
    }

    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);
    for (const block of world.blocks) {
      const x = 8 + block.c * cell + 3;
      const y = 64 + block.r * cell + 3;
      const s = cell - 6;
      ctx.fillStyle = block.hp > world.turn / 2 ? INK : MID;
      ctx.fillRect(x, y, s, s);
      ctx.fillStyle = LCD;
      ctx.font = "700 14px Galmuri11, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(block.hp), x + s / 2, y + s / 2 + 5);
    }
    for (const pick of world.picks) {
      const px = 8 + pick.c * cell + cell / 2;
      const py = 64 + pick.r * cell + cell / 2;
      pixelSquare(ctx, px, py, cell * 0.45, INK);
      ctx.fillStyle = LCD;
      ctx.font = "700 12px Galmuri11, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("+", px, py + 4);
    }
    if (world.phase === "aim" && world.aiming) {
      ctx.strokeStyle = MID;
      ctx.setLineDash([4, 8]);
      ctx.beginPath();
      ctx.moveTo(world.sx, originY);
      ctx.lineTo(world.sx + world.dirx * 140, originY + world.diry * 140);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const ball of world.balls) {
      if (!ball.live) continue;
      pixelSquare(ctx, ball.x, ball.y, radius * 2, INK);
    }
    pixelSquare(ctx, world.sx, originY, 16, MID);
    ctx.font = "700 16px Galmuri11, sans-serif";
    ctx.fillStyle = INK;
    ctx.textAlign = "left";
    ctx.fillText(`구슬 ${world.count}`, 14, 32);
    ctx.textAlign = "right";
    ctx.fillText(`${world.score}`, w - 14, 32);
  });

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="구슬탄. 끌어 조준하고 손을 떼면 발사해요" />
      {!ui.started && !ui.dead ? <Hint>끌어 조준하고, 손을 떼면 발사</Hint> : null}
      {ui.dead ? <ResultCard title="블록이 바닥에 닿았어요" detail={`${ui.score}개 깨뜨림`} onRestart={onRestart} /> : null}
    </div>
  );
}
