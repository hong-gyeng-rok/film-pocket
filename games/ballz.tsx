"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { clamp } from "@/lib/rng";
import { INK, LCD, MID, SOFT, pixelSquare } from "@/lib/dmg";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type Block = { c: number; r: number; hp: number; flash: number };
type Pickup = { c: number; r: number };
type Ball = { x: number; y: number; vx: number; vy: number; live: boolean };
type Spark = { x: number; y: number; vx: number; vy: number; life: number };
type World = {
  phase: "aim" | "fly";
  sx: number;
  count: number;
  turn: number;
  blocks: Block[];
  picks: Pickup[];
  balls: Ball[];
  sparks: Spark[];
  queue: number;
  launch: number;
  dirx: number;
  diry: number;
  aiming: boolean;
  flyTime: number;
  fast: boolean;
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
  if (Math.random() < 0.6 && use.length) {
    world.picks.push({ c: use.pop() ?? 0, r: 0 });
  }
  for (const c of use) {
    const tough = world.turn >= 4 && Math.random() < 0.2;
    world.blocks.push({ c, r: 0, hp: tough ? world.turn * 2 : world.turn, flash: 0 });
  }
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
  const [ui, setUi] = useState({ score: 0, turn: 1, dead: false, started: false });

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
        sparks: [],
        queue: 0,
        launch: 0,
        dirx: 0,
        diry: -1,
        aiming: false,
        flyTime: 0,
        fast: false,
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
    const speed = cell * 8.6;
    const radius = 5;
    const originY = h - 28;
    const dangerY = 64 + ROWS * cell;

    if (running) {
      for (const s of world.sparks) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
      }
      world.sparks = world.sparks.filter((s) => s.life > 0);
      for (const block of world.blocks) {
        if (block.flash > 0) block.flash = Math.max(0, block.flash - dt);
      }

      if (!world.dead) {
        if (world.phase === "aim") {
          if (input.pressed) {
            world.aiming = true;
            if (!world.started) {
              world.started = true;
              setUi({ score: world.score, turn: world.turn, dead: false, started: true });
            }
          }
          if (world.aiming && (input.down || input.released)) {
            const vx = input.x - world.sx;
            let vy = input.y - originY;
            if (vy > -18) vy = -18;
            const len = Math.hypot(vx, vy) || 1;
            world.dirx = vx / len;
            world.diry = vy / len;
          }
          if (world.aiming && input.released) {
            world.phase = "fly";
            world.flyTime = 0;
            world.fast = false;
            world.queue = world.count;
            world.launch = 0;
            world.backX = null;
            world.balls = [];
            world.aiming = false;
            world.got = 0;
            fx("tap");
          }
        } else {
          if (input.tap || input.key === " ") world.fast = true;
          const timeScale = world.fast || world.flyTime > 3.5 ? 2.4 : 1;
          const simDt = dt * timeScale;
          world.flyTime += dt;
          if (world.flyTime > 9) {
            for (const ball of world.balls) ball.live = false;
            world.queue = 0;
          }
          world.launch -= simDt;
          if (world.queue > 0 && world.launch <= 0) {
            world.balls.push({
              x: world.sx,
              y: originY,
              vx: world.dirx * speed,
              vy: world.diry * speed,
              live: true,
            });
            world.queue -= 1;
            world.launch = 0.075;
          }
          const steps = timeScale > 1 ? 4 : 2;
          for (let step = 0; step < steps; step += 1) {
            for (const ball of world.balls) {
              if (!ball.live) continue;
              ball.x += (ball.vx * simDt) / steps;
              ball.y += (ball.vy * simDt) / steps;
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
              // Guard near-horizontal infinite bounces
              if (Math.abs(ball.vy) < speed * 0.08) {
                ball.vy = (ball.vy >= 0 ? 1 : -1) * speed * 0.12;
              }
              for (let i = world.blocks.length - 1; i >= 0; i -= 1) {
                const block = world.blocks[i];
                const x = 8 + block.c * cell + 3;
                const y = 64 + block.r * cell + 3;
                const s = cell - 6;
                if (!hitRect(ball, x, y, s, radius)) continue;
                block.hp -= 1;
                block.flash = 0.08;
                fx("hit");
                if (block.hp <= 0) {
                  world.blocks.splice(i, 1);
                  world.score += 1;
                  scoreRef.current(world.score);
                  const cx = x + s / 2;
                  const cy = y + s / 2;
                  for (let k = 0; k < 6; k += 1) {
                    const ang = (Math.PI * 2 * k) / 6;
                    world.sparks.push({ x: cx, y: cy, vx: Math.cos(ang) * 85, vy: Math.sin(ang) * 85, life: 0.25 });
                  }
                  setUi({ score: world.score, turn: world.turn, dead: false, started: true });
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
              world.fast = false;
              world.balls = [];
              setUi({ score: world.score, turn: world.turn, dead: false, started: true });
            }
          }
        }
        if (world.dead && !world.reported) {
          world.reported = true;
          fx("fail");
          setUi({ score: world.score, turn: world.turn, dead: true, started: true });
        }
      }
    }

    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);

    // Top ceiling & bottom danger line
    ctx.fillStyle = MID;
    ctx.fillRect(0, 46, w, 2);
    ctx.strokeStyle = SOFT;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(8, Math.min(originY - 18, dangerY));
    ctx.lineTo(w - 8, Math.min(originY - 18, dangerY));
    ctx.stroke();
    ctx.setLineDash([]);

    // Blocks
    for (const block of world.blocks) {
      const x = 8 + block.c * cell + 3;
      const y = 64 + block.r * cell + 3;
      const s = cell - 6;
      const danger = block.r >= ROWS - 1;
      ctx.fillStyle = block.flash > 0 ? SOFT : block.hp > world.turn ? INK : block.hp > world.turn / 2 ? INK : MID;
      ctx.fillRect(x, y, s, s);
      if (danger) {
        ctx.strokeStyle = LCD;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 3, y + 3, s - 6, s - 6);
      }
      ctx.fillStyle = block.flash > 0 ? INK : LCD;
      ctx.font = "700 14px Galmuri11, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(block.hp), x + s / 2, y + s / 2 + 5);
    }

    // Extra ball pickups
    for (const pick of world.picks) {
      const px = 8 + pick.c * cell + cell / 2;
      const py = 64 + pick.r * cell + cell / 2;
      pixelSquare(ctx, px, py, cell * 0.45, INK);
      ctx.fillStyle = LCD;
      ctx.font = "700 12px Galmuri11, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("+", px, py + 4);
    }

    // Aiming line with 1-bounce wall reflection
    if (world.phase === "aim" && world.aiming) {
      let ax = world.sx;
      let ay = originY;
      let dx = world.dirx;
      let dy = world.diry;
      let rem = Math.min(h * 0.65, 360);
      ctx.strokeStyle = MID;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      for (let bounce = 0; bounce < 2 && rem > 0; bounce += 1) {
        const tx = dx < 0 ? (radius + 4 - ax) / dx : dx > 0 ? (w - radius - 4 - ax) / dx : Infinity;
        const ty = dy < 0 ? (radius + 48 - ay) / dy : Infinity;
        const t = Math.min(rem, tx, ty);
        ax += dx * t;
        ay += dy * t;
        ctx.lineTo(ax, ay);
        rem -= t;
        if (t === tx) dx = -dx;
        else if (t === ty) dy = -dy;
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    for (const ball of world.balls) {
      if (!ball.live) continue;
      pixelSquare(ctx, ball.x, ball.y, radius * 2, INK);
    }
    for (const s of world.sparks) {
      pixelSquare(ctx, s.x, s.y, 4, MID);
    }

    pixelSquare(ctx, world.sx, originY, 16, MID);
    if (world.phase === "fly" && (world.fast || world.flyTime > 3.5)) {
      ctx.fillStyle = MID;
      ctx.font = "700 12px Galmuri11, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("▶▶ 2×", w / 2, originY + 4);
    }

    ctx.font = "700 15px Galmuri11, sans-serif";
    ctx.fillStyle = INK;
    ctx.textAlign = "left";
    ctx.fillText(`구슬 ${world.count}`, 14, 30);
    ctx.textAlign = "center";
    ctx.fillText(`${world.turn}턴`, w / 2, 30);
    ctx.textAlign = "right";
    ctx.fillText(`${world.score}개`, w - 14, 30);
  });

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="구슬탄. 끌어 조준하고 손을 떼면 발사해요" />
      {!ui.started && !ui.dead ? <Hint>끌어 조준해 발사 · 날아갈 때 탭하면 가속</Hint> : null}
      {ui.dead ? (
        <ResultCard title="블록이 바닥에 닿았어요" detail={`${ui.score}개 파괴 · ${ui.turn}턴`} onRestart={onRestart} />
      ) : null}
    </div>
  );
}
