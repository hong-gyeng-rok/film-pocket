"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { INK, LCD, MID, SOFT, blitFit, pixelSquare } from "@/lib/dmg";
import { CATCH } from "@/lib/glyphs";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type Point = { x: number; y: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number };
type Bonus = { x: number; y: number; ttl: number; maxTtl: number };
type World = {
  cols: number;
  rows: number;
  snake: Point[];
  dir: Point;
  queue: Point[];
  food: Point | null;
  bonus: Bonus | null;
  eaten: number;
  sparks: Spark[];
  acc: number;
  score: number;
  dead: boolean;
  won: boolean;
  reported: boolean;
  started: boolean;
};

function emptyCell(world: World, extra?: Point | null): Point | null {
  const occupied = new Set(world.snake.map((p) => `${p.x},${p.y}`));
  if (extra) occupied.add(`${extra.x},${extra.y}`);
  const free: Point[] = [];
  for (let y = 0; y < world.rows; y += 1) {
    for (let x = 0; x < world.cols; x += 1) {
      if (!occupied.has(`${x},${y}`)) free.push({ x, y });
    }
  }
  if (!free.length) return null;
  return free[Math.floor(Math.random() * free.length)];
}

export function SnakeGame({ paused, onScore, onRestart }: GameProps) {
  const worldRef = useRef<World | null>(null);
  const scoreRef = useLatest(onScore);
  const [ui, setUi] = useState({ score: 0, dead: false, won: false, started: false });

  const canvasRef = useGameCanvas(paused, ({ ctx, w, h, dt, running, input }) => {
    const hudH = 38;
    const cell = Math.max(18, Math.floor(Math.min(w, h - hudH) / 17));
    const cols = Math.max(8, Math.floor((w - 12) / cell));
    const rows = Math.max(10, Math.floor((h - hudH - 12) / cell));
    const ox = Math.floor((w - cols * cell) / 2);
    const oy = hudH + Math.floor((h - hudH - rows * cell) / 2);

    let world = worldRef.current;
    if (!world) {
      const sx = Math.floor(cols / 2);
      const sy = Math.floor(rows / 2);
      const snake = [
        { x: sx, y: sy },
        { x: sx - 1, y: sy },
        { x: sx - 2, y: sy },
      ];
      world = {
        cols,
        rows,
        snake,
        dir: { x: 1, y: 0 },
        queue: [],
        food: null,
        bonus: null,
        eaten: 0,
        sparks: [],
        acc: 0,
        score: 0,
        dead: false,
        won: false,
        reported: false,
        started: false,
      };
      world.food = emptyCell(world);
      worldRef.current = world;
    }

    if (running) {
      for (const s of world.sparks) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
      }
      world.sparks = world.sparks.filter((s) => s.life > 0);

      if (!world.dead && !world.won) {
        const swipe = input.swipe;
        const key = input.key;
        let cand: Point | null = null;
        if (swipe === "left" || key === "ArrowLeft") cand = { x: -1, y: 0 };
        else if (swipe === "right" || key === "ArrowRight") cand = { x: 1, y: 0 };
        else if (swipe === "up" || key === "ArrowUp") cand = { x: 0, y: -1 };
        else if (swipe === "down" || key === "ArrowDown") cand = { x: 0, y: 1 };

        if (cand) {
          const refDir = world.queue[world.queue.length - 1] ?? world.dir;
          const isOpposite = cand.x === -refDir.x && cand.y === -refDir.y;
          const isSame = cand.x === refDir.x && cand.y === refDir.y;
          if (!isOpposite && !isSame && world.queue.length < 2) {
            world.queue.push(cand);
          }
          if (!world.started) {
            world.started = true;
            setUi({ score: world.score, dead: false, won: false, started: true });
          }
        }

        if (world.started) {
          if (world.bonus) {
            world.bonus.ttl -= dt;
            if (world.bonus.ttl <= 0) world.bonus = null;
          }
          world.acc += dt;
          const step = Math.max(0.068, 0.148 - world.eaten * 0.003);
          if (world.acc >= step) {
            world.acc -= step;
            const nextDir = world.queue.shift();
            if (nextDir) world.dir = nextDir;
            const head = {
              x: world.snake[0].x + world.dir.x,
              y: world.snake[0].y + world.dir.y,
            };
            const ateFood = world.food != null && head.x === world.food.x && head.y === world.food.y;
            const ateBonus = world.bonus != null && head.x === world.bonus.x && head.y === world.bonus.y;
            const bodyToCheck = ateFood ? world.snake : world.snake.slice(0, -1);
            if (
              head.x < 0 ||
              head.y < 0 ||
              head.x >= world.cols ||
              head.y >= world.rows ||
              bodyToCheck.some((part) => part.x === head.x && part.y === head.y)
            ) {
              world.dead = true;
            } else {
              world.snake.unshift(head);
              if (ateFood) {
                world.score += 1;
                world.eaten += 1;
                scoreRef.current(world.score);
                fx("score");
                const fxX = ox + head.x * cell + cell / 2;
                const fxY = oy + head.y * cell + cell / 2;
                for (let i = 0; i < 6; i += 1) {
                  const ang = (Math.PI * 2 * i) / 6;
                  world.sparks.push({ x: fxX, y: fxY, vx: Math.cos(ang) * 70, vy: Math.sin(ang) * 70, life: 0.25 });
                }
                world.food = emptyCell(world, world.bonus);
                if (!world.food) world.won = true;
                else if (world.eaten % 5 === 0 && !world.bonus) {
                  const spot = emptyCell(world, world.food);
                  if (spot) world.bonus = { x: spot.x, y: spot.y, ttl: 6.5, maxTtl: 6.5 };
                }
                setUi({ score: world.score, dead: false, won: world.won, started: true });
              } else {
                world.snake.pop();
              }
              if (ateBonus && world.bonus) {
                world.score += 3;
                scoreRef.current(world.score);
                fx("win");
                const bx = ox + head.x * cell + cell / 2;
                const by = oy + head.y * cell + cell / 2;
                for (let i = 0; i < 10; i += 1) {
                  const ang = (Math.PI * 2 * i) / 10;
                  world.sparks.push({ x: bx, y: by, vx: Math.cos(ang) * 95, vy: Math.sin(ang) * 95, life: 0.35 });
                }
                world.bonus = null;
                setUi({ score: world.score, dead: false, won: world.won, started: true });
              }
            }
          }
        }

        if ((world.dead || world.won) && !world.reported) {
          world.reported = true;
          fx(world.won ? "win" : "fail");
          setUi({ score: world.score, dead: world.dead, won: world.won, started: true });
        }
      }
    }

    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);

    // Top HUD
    ctx.fillStyle = INK;
    ctx.font = "700 16px Galmuri11, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`점수 ${world.score}`, ox, 26);
    ctx.textAlign = "right";
    ctx.fillText(`길이 ${world.snake.length}`, ox + world.cols * cell, 26);

    // Bonus timer bar in HUD center
    if (world.bonus) {
      const barW = 72;
      const bx = w / 2 - barW / 2;
      ctx.fillStyle = SOFT;
      ctx.fillRect(bx, 16, barW, 8);
      ctx.fillStyle = INK;
      ctx.fillRect(bx, 16, Math.max(2, barW * (world.bonus.ttl / world.bonus.maxTtl)), 8);
    }

    // Playfield border + subtle checkerboard
    ctx.fillStyle = INK;
    ctx.fillRect(ox - 2, oy - 2, world.cols * cell + 4, world.rows * cell + 4);
    for (let r = 0; r < world.rows; r += 1) {
      for (let c = 0; c < world.cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? SOFT : LCD;
        ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
      }
    }

    // Food
    if (world.food) {
      blitFit(ctx, CATCH.peach, ox + world.food.x * cell + cell / 2, oy + world.food.y * cell + cell / 2, cell - 2);
    }

    // Timed bonus fruit (+3)
    if (world.bonus && (world.bonus.ttl > 1.8 || Math.floor(world.bonus.ttl * 10) % 2 === 0)) {
      blitFit(ctx, CATCH.persimmon, ox + world.bonus.x * cell + cell / 2, oy + world.bonus.y * cell + cell / 2, cell);
    }

    // Snake body + directional eyes on head
    world.snake.forEach((part, index) => {
      const px = ox + part.x * cell;
      const py = oy + part.y * cell;
      ctx.fillStyle = index === 0 ? INK : index % 2 === 0 ? MID : INK;
      const inset = index === 0 ? 1 : 2;
      ctx.fillRect(px + inset, py + inset, cell - inset * 2, cell - inset * 2);
      if (index === 0) {
        ctx.fillStyle = LCD;
        const eye = Math.max(2, Math.floor(cell * 0.16));
        const cx = px + cell / 2 + world.dir.x * (cell * 0.2);
        const cy = py + cell / 2 + world.dir.y * (cell * 0.2);
        const perpX = world.dir.y * (cell * 0.22);
        const perpY = world.dir.x * (cell * 0.22);
        ctx.fillRect(cx + perpX - eye / 2, cy + perpY - eye / 2, eye, eye);
        ctx.fillRect(cx - perpX - eye / 2, cy - perpY - eye / 2, eye, eye);
      }
    });

    for (const s of world.sparks) {
      pixelSquare(ctx, s.x, s.y, 4, INK);
    }
  });

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="뱀. 스와이프하거나 방향키로 움직이세요" />
      {!ui.started && !ui.dead && !ui.won ? <Hint>스와이프해서 방향을 바꾸세요</Hint> : null}
      {ui.dead ? <ResultCard title="꼬리를 물었어요" detail={`${ui.score}점`} onRestart={onRestart} /> : null}
      {ui.won ? <ResultCard title="판을 다 채웠어요!" detail={`${ui.score}점`} onRestart={onRestart} action="한 판 더" /> : null}
    </div>
  );
}
