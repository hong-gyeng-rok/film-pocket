"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { INK, LCD, MID, SOFT, blitFit } from "@/lib/dmg";
import { CATCH } from "@/lib/glyphs";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type Point = { x: number; y: number };
type World = {
  cols: number;
  rows: number;
  snake: Point[];
  dir: Point;
  next: Point;
  food: Point;
  acc: number;
  score: number;
  dead: boolean;
  reported: boolean;
  started: boolean;
};

function emptyCell(world: World) {
  for (let n = 0; n < 80; n += 1) {
    const cell = { x: Math.floor(Math.random() * world.cols), y: Math.floor(Math.random() * world.rows) };
    if (!world.snake.some((part) => part.x === cell.x && part.y === cell.y)) return cell;
  }
  return { x: 0, y: 0 };
}

export function SnakeGame({ paused, onScore, onRestart }: GameProps) {
  const worldRef = useRef<World | null>(null);
  const scoreRef = useLatest(onScore);
  const [ui, setUi] = useState({ score: 0, dead: false, started: false });

  const canvasRef = useGameCanvas(paused, ({ ctx, w, h, dt, running, input }) => {
    const cell = Math.max(18, Math.floor(Math.min(w, h) / 18));
    const cols = Math.max(8, Math.floor(w / cell));
    const rows = Math.max(10, Math.floor(h / cell));
    let world = worldRef.current;
    if (!world) {
      const snake = [
        { x: Math.floor(cols / 2), y: Math.floor(rows / 2) },
        { x: Math.floor(cols / 2) - 1, y: Math.floor(rows / 2) },
        { x: Math.floor(cols / 2) - 2, y: Math.floor(rows / 2) },
      ];
      world = {
        cols,
        rows,
        snake,
        dir: { x: 1, y: 0 },
        next: { x: 1, y: 0 },
        food: { x: 0, y: 0 },
        acc: 0,
        score: 0,
        dead: false,
        reported: false,
        started: false,
      };
      world.food = emptyCell(world);
      worldRef.current = world;
    }

    if (running && !world.dead) {
      const swipe = input.swipe;
      const key = input.key;
      let nx = world.next.x;
      let ny = world.next.y;
      if (swipe === "left" || key === "ArrowLeft") {
        nx = -1;
        ny = 0;
      } else if (swipe === "right" || key === "ArrowRight") {
        nx = 1;
        ny = 0;
      } else if (swipe === "up" || key === "ArrowUp") {
        nx = 0;
        ny = -1;
      } else if (swipe === "down" || key === "ArrowDown") {
        nx = 0;
        ny = 1;
      }
      if (!(nx === -world.dir.x && ny === -world.dir.y) && (nx !== world.next.x || ny !== world.next.y)) {
        world.next = { x: nx, y: ny };
        world.started = true;
      }
      if (world.started) {
        world.acc += dt;
        const step = Math.max(0.07, 0.15 - world.score * 0.004);
        if (world.acc >= step) {
          world.acc = 0;
          world.dir = world.next;
          const head = {
            x: world.snake[0].x + world.dir.x,
            y: world.snake[0].y + world.dir.y,
          };
          if (head.x < 0 || head.y < 0 || head.x >= world.cols || head.y >= world.rows || world.snake.some((part) => part.x === head.x && part.y === head.y)) {
            world.dead = true;
          } else {
            world.snake.unshift(head);
            if (head.x === world.food.x && head.y === world.food.y) {
              world.score += 1;
              scoreRef.current(world.score);
              fx("score");
              world.food = emptyCell(world);
              setUi({ score: world.score, dead: false, started: true });
            } else {
              world.snake.pop();
            }
          }
        }
      }
      if (world.dead && !world.reported) {
        world.reported = true;
        fx("fail");
        setUi({ score: world.score, dead: true, started: true });
      }
    }

    const ox = (w - world.cols * cell) / 2;
    const oy = (h - world.rows * cell) / 2;
    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = SOFT;
    ctx.fillRect(ox, oy, world.cols * cell, world.rows * cell);
    blitFit(ctx, CATCH.peach, ox + world.food.x * cell + cell / 2, oy + world.food.y * cell + cell / 2, cell - 4);
    world.snake.forEach((part, index) => {
      ctx.fillStyle = index === 0 ? INK : MID;
      ctx.fillRect(ox + part.x * cell + 2, oy + part.y * cell + 2, cell - 4, cell - 4);
    });
  });

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="뱀. 스와이프하거나 방향키로 움직이세요" />
      {!ui.started && !ui.dead ? <Hint>스와이프해서 방향을 바꾸세요</Hint> : null}
      {ui.dead ? <ResultCard title="꼬리를 물었어요" detail={`사과 ${ui.score}개`} onRestart={onRestart} /> : null}
    </div>
  );
}
