"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { INK, LCD, MID, SOFT, blitFit } from "@/lib/dmg";
import { ACTORS } from "@/lib/glyphs";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type Pipe = { x: number; gapY: number; gap: number; scored: boolean };
type World = {
  y: number;
  vy: number;
  pipes: Pipe[];
  score: number;
  dead: boolean;
  reported: boolean;
  started: boolean;
  since: number;
};

export function FlappyGame({ paused, onScore, onRestart }: GameProps) {
  const worldRef = useRef<World | null>(null);
  const scoreRef = useLatest(onScore);
  const [ui, setUi] = useState({ score: 0, dead: false, started: false });

  const canvasRef = useGameCanvas(paused, ({ ctx, w, h, dt, running, input }) => {
    let world = worldRef.current;
    if (!world) {
      world = {
        y: h * 0.45,
        vy: 0,
        pipes: [],
        score: 0,
        dead: false,
        reported: false,
        started: false,
        since: 0,
      };
      worldRef.current = world;
    }

    if (running && !world.dead) {
      const flap = input.pressed || input.key === " " || input.key === "ArrowUp";
      if (flap) {
        if (!world.started) setUi({ score: 0, dead: false, started: true });
        world.started = true;
        world.vy = -430;
        fx("tap");
      }
      if (world.started) {
        world.vy += 1480 * dt;
        world.y += world.vy * dt;
        world.since += dt;
        const speed = 168 + world.score * 6;
        const gap = Math.max(128, Math.min(190, h * 0.3));
        const last = world.pipes[world.pipes.length - 1];
        if (!last || last.x < w - 230) {
          const margin = 64;
          const gapY = margin + Math.random() * Math.max(20, h - gap - margin * 2 - 28);
          world.pipes.push({ x: w + 20, gapY, gap, scored: false });
        }
        for (const pipe of world.pipes) pipe.x -= speed * dt;
        world.pipes = world.pipes.filter((pipe) => pipe.x > -80);
        const bx = w * 0.28;
        const br = 15;
        if (world.y > h - 28 - br || world.y < br + 4) world.dead = true;
        for (const pipe of world.pipes) {
          const hitX = bx + br > pipe.x && bx - br < pipe.x + 62;
          const inGap = world.y - br > pipe.gapY && world.y + br < pipe.gapY + pipe.gap;
          if (hitX && !inGap) world.dead = true;
          if (!pipe.scored && pipe.x + 62 < bx) {
            pipe.scored = true;
            world.score += 1;
            fx("score");
            scoreRef.current(world.score);
            setUi({ score: world.score, dead: false, started: true });
          }
        }
        if (world.dead && !world.reported) {
          world.reported = true;
          fx("fail");
          setUi({ score: world.score, dead: true, started: true });
        }
      }
    }

    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = SOFT;
    for (let i = 0; i < 6; i += 1) {
      const bw = w / 7;
      const bh = 40 + ((i * 37) % 70);
      ctx.fillRect(i * (bw + 8) - ((world.since * 18) % (bw + 8)), h - 28 - bh, bw, bh);
    }
    const bx = w * 0.28;
    for (const pipe of world.pipes) {
      ctx.fillStyle = INK;
      ctx.fillRect(pipe.x, 0, 62, pipe.gapY);
      ctx.fillRect(pipe.x, pipe.gapY + pipe.gap, 62, h - (pipe.gapY + pipe.gap));
      ctx.fillStyle = MID;
      ctx.fillRect(pipe.x + 8, 0, 8, pipe.gapY);
      ctx.fillRect(pipe.x + 8, pipe.gapY + pipe.gap, 8, h);
    }
    ctx.fillStyle = MID;
    ctx.fillRect(0, h - 28, w, 28);
    ctx.save();
    ctx.translate(bx, world.y);
    ctx.rotate(Math.max(-0.6, Math.min(0.9, world.vy / 700)));
    blitFit(ctx, ACTORS.bird, 0, 0, 36);
    ctx.restore();
    ctx.fillStyle = INK;
    ctx.font = "700 28px Galmuri11, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(world.score), w / 2, 48);
  });

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="탭플라이. 탭하거나 스페이스로 날아요" />
      {!ui.started && !ui.dead ? <Hint>탭해서 셔터를 띄우세요</Hint> : null}
      {ui.dead ? <ResultCard title="떨어졌어요" detail={`${ui.score}칸을 지나쳤어요`} onRestart={onRestart} /> : null}
    </div>
  );
}
