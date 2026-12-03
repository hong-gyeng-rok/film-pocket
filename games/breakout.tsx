"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { clamp } from "@/lib/rng";
import { INK, LCD, MID, SOFT, pixelDisc } from "@/lib/dmg";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type Brick = { x: number; y: number; w: number; h: number; alive: boolean; color: string };
type World = {
  bricks: Brick[];
  ballX: number;
  ballY: number;
  vx: number;
  vy: number;
  stuck: boolean;
  paddle: number;
  score: number;
  lives: number;
  dead: boolean;
  won: boolean;
  reported: boolean;
  started: boolean;
  shake: number;
};

function circleRect(cx: number, cy: number, r: number, brick: Brick) {
  const x = clamp(cx, brick.x, brick.x + brick.w);
  const y = clamp(cy, brick.y, brick.y + brick.h);
  return (cx - x) ** 2 + (cy - y) ** 2 <= r * r;
}

export function BreakoutGame({ paused, onScore, onRestart }: GameProps) {
  const worldRef = useRef<World | null>(null);
  const scoreRef = useLatest(onScore);
  const [ui, setUi] = useState({ score: 0, dead: false, won: false, started: false });

  const canvasRef = useGameCanvas(paused, ({ ctx, w, h, dt, running, input }) => {
    let world = worldRef.current;
    if (!world) {
      const bricks: Brick[] = [];
      const cols = 7;
      const bw = (w - 24) / cols;
      const colors = [INK, MID, SOFT];
      for (let row = 0; row < 5; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          bricks.push({
            x: 12 + col * bw,
            y: 64 + row * 24,
            w: bw - 4,
            h: 20,
            alive: true,
            color: colors[row % colors.length],
          });
        }
      }
      world = {
        bricks,
        ballX: w / 2,
        ballY: h - 58,
        vx: 160,
        vy: -280,
        stuck: true,
        paddle: w / 2,
        score: 0,
        lives: 3,
        dead: false,
        won: false,
        reported: false,
        started: false,
        shake: 0,
      };
      worldRef.current = world;
    }

    const paddleW = Math.max(72, w * 0.22);
    if (running && !world.dead && !world.won) {
      if (input.down || input.keys.has("ArrowLeft") || input.keys.has("ArrowRight")) world.started = true;
      if (input.down) world.paddle = clamp(input.x, paddleW / 2, w - paddleW / 2);
      if (input.keys.has("ArrowLeft")) world.paddle = clamp(world.paddle - 360 * dt, paddleW / 2, w - paddleW / 2);
      if (input.keys.has("ArrowRight")) world.paddle = clamp(world.paddle + 360 * dt, paddleW / 2, w - paddleW / 2);
      if (world.stuck) {
        world.ballX = world.paddle;
        world.ballY = h - 58;
        if (input.released || input.key === " ") {
          world.stuck = false;
          world.started = true;
          world.vx = 150;
          world.vy = -300;
        }
      } else {
        world.ballX += world.vx * dt;
        world.ballY += world.vy * dt;
        if (world.ballX < 8) {
          world.ballX = 8;
          world.vx *= -1;
        }
        if (world.ballX > w - 8) {
          world.ballX = w - 8;
          world.vx *= -1;
        }
        if (world.ballY < 8) {
          world.ballY = 8;
          world.vy *= -1;
        }
        const py = h - 40;
        if (world.vy > 0 && world.ballY > py - 10 && world.ballY < py + 12 && Math.abs(world.ballX - world.paddle) < paddleW / 2 + 8) {
          world.ballY = py - 10;
          const hit = (world.ballX - world.paddle) / (paddleW / 2);
          world.vx = hit * 280;
          world.vy = -Math.abs(world.vy);
          fx("tap");
        }
        for (const brick of world.bricks) {
          if (!brick.alive) continue;
          if (!circleRect(world.ballX, world.ballY, 7, brick)) continue;
          brick.alive = false;
          world.score += 10;
          scoreRef.current(world.score);
          world.shake = 0.08;
          const fromLeft = Math.abs(world.ballX - brick.x);
          const fromRight = Math.abs(world.ballX - (brick.x + brick.w));
          const fromTop = Math.abs(world.ballY - brick.y);
          const fromBottom = Math.abs(world.ballY - (brick.y + brick.h));
          const min = Math.min(fromLeft, fromRight, fromTop, fromBottom);
          if (min === fromLeft || min === fromRight) world.vx *= -1;
          else world.vy *= -1;
          fx("hit");
          setUi({ score: world.score, dead: false, won: false, started: true });
          break;
        }
        if (world.bricks.every((brick) => !brick.alive)) world.won = true;
        if (world.ballY > h + 16) {
          world.lives -= 1;
          world.stuck = true;
          fx("fail");
          if (world.lives <= 0) world.dead = true;
        }
      }
      if (world.shake > 0) world.shake -= dt;
      if ((world.dead || world.won) && !world.reported) {
        world.reported = true;
        if (world.won) fx("win");
        setUi({ score: world.score, dead: world.dead, won: world.won, started: true });
      }
    }

    ctx.save();
    if (world.shake > 0) ctx.translate((Math.random() - 0.5) * 4, 0);
    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);
    for (const brick of world.bricks) {
      if (!brick.alive) continue;
      ctx.fillStyle = brick.color;
      ctx.fillRect(brick.x, brick.y, brick.w, brick.h);
    }
    ctx.fillStyle = INK;
    ctx.fillRect(world.paddle - paddleW / 2, h - 40, paddleW, 12);
    pixelDisc(ctx, world.ballX, world.ballY, 7, INK);
    ctx.fillStyle = INK;
    ctx.font = "700 18px Galmuri11, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`${world.score}`, 16, 36);
    ctx.textAlign = "right";
    ctx.fillText(`목숨 ${world.lives}`, w - 16, 36);
    ctx.restore();
  });

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="벽돌깨기. 패들을 드래그하세요" />
      {!ui.started && !ui.dead ? <Hint>패들을 드래그하고, 떼면 공이 나가요</Hint> : null}
      {ui.dead ? <ResultCard title="공을 놓쳤어요" detail={`${ui.score}점`} onRestart={onRestart} /> : null}
      {ui.won ? <ResultCard title="벽을 비웠어요" detail={`${ui.score}점`} onRestart={onRestart} action="한 판 더" /> : null}
    </div>
  );
}
