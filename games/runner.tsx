"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { INK, LCD, MID, SOFT, blitFit } from "@/lib/dmg";
import { ACTORS } from "@/lib/glyphs";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type Obs = { lane: number; y: number; kind: "block" | "hurdle" };
type World = {
  lane: number;
  x: number;
  jump: number;
  vy: number;
  obs: Obs[];
  spawn: number;
  dist: number;
  score: number;
  dead: boolean;
  reported: boolean;
  started: boolean;
};

export function RunnerGame({ paused, onScore, onRestart }: GameProps) {
  const worldRef = useRef<World | null>(null);
  const scoreRef = useLatest(onScore);
  const [ui, setUi] = useState({ score: 0, dead: false, started: false });

  const canvasRef = useGameCanvas(paused, ({ ctx, w, h, dt, running, input }) => {
    let world = worldRef.current;
    if (!world) {
      world = { lane: 1, x: 1, jump: 0, vy: 0, obs: [], spawn: 0.4, dist: 0, score: 0, dead: false, reported: false, started: false };
      worldRef.current = world;
    }
    if (running && !world.dead) {
      if (input.swipe === "left" || input.key === "ArrowLeft") {
        world.lane = Math.max(0, world.lane - 1);
        world.started = true;
      }
      if (input.swipe === "right" || input.key === "ArrowRight") {
        world.lane = Math.min(2, world.lane + 1);
        world.started = true;
      }
      if ((input.swipe === "up" || input.key === "ArrowUp" || input.key === " ") && world.jump <= 0) {
        world.vy = -720;
        world.started = true;
        fx("tap");
      }
      if (!world.started && (input.pressed || input.swipe)) world.started = true;
      if (world.started) {
        world.vy += 1800 * dt;
        world.jump = Math.max(0, world.jump + world.vy * dt);
        if (world.jump <= 0) world.vy = 0;
        world.x += (world.lane - world.x) * Math.min(1, dt * 12);
        const speed = 260 + world.score * 4;
        world.dist += speed * dt;
        const nextScore = Math.floor(world.dist / 48);
        if (nextScore !== world.score) {
          world.score = nextScore;
          scoreRef.current(world.score);
          setUi({ score: world.score, dead: false, started: true });
        }
        world.spawn -= dt;
        if (world.spawn <= 0) {
          world.spawn = Math.max(0.42, 0.95 - world.score * 0.01);
          const lane = Math.floor(Math.random() * 3);
          world.obs.push({ lane, y: -40, kind: Math.random() < 0.35 ? "hurdle" : "block" });
        }
        for (const obs of world.obs) obs.y += speed * dt;
        const py = h * 0.78;
        const playerLane = Math.round(world.x);
        for (const obs of world.obs) {
          if (obs.lane !== playerLane) continue;
          if (obs.y > py - 20 && obs.y < py + 36) {
            if (obs.kind === "hurdle" && world.jump > 28) continue;
            world.dead = true;
          }
        }
        world.obs = world.obs.filter((obs) => obs.y < h + 40);
      }
      if (world.dead && !world.reported) {
        world.reported = true;
        fx("fail");
        setUi({ score: world.score, dead: true, started: true });
      }
    }

    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);
    const margin = 8;
    const gap = 4;
    const laneW = Math.max(12, (w - margin * 2 - gap * 2) / 3);
    const laneLeft = (lane: number) => margin + lane * (laneW + gap);
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i === 1 ? SOFT : LCD;
      ctx.fillRect(laneLeft(i), 0, laneW, h);
    }
    for (const obs of world.obs) {
      const x = laneLeft(obs.lane) + 4;
      ctx.fillStyle = obs.kind === "hurdle" ? MID : INK;
      const oh = obs.kind === "hurdle" ? 22 : 46;
      ctx.fillRect(x, obs.y, Math.max(8, laneW - 8), oh);
    }
    const bodyW = Math.min(28, laneW - 6);
    const px = Math.min(w - bodyW / 2, Math.max(bodyW / 2, laneLeft(world.x) + laneW / 2));
    const py = Math.min(h - 8, Math.max(bodyW, h * 0.78 - world.jump));
    ctx.fillStyle = INK;
    ctx.fillRect(px - bodyW / 2, py - 8, bodyW, 36);
    blitFit(ctx, ACTORS.face, px, py - Math.min(12, bodyW * 0.35), Math.min(26, bodyW));
    ctx.fillStyle = INK;
    ctx.font = "700 28px Galmuri11, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(world.score), w / 2, 46);
  });

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="세 갈래. 좌우로 피하고 위로 점프하세요" />
      {!ui.started && !ui.dead ? <Hint>좌우로 피하고, 위로 점프</Hint> : null}
      {ui.dead ? <ResultCard title="부딪혔어요" detail={`${ui.score}m`} onRestart={onRestart} /> : null}
    </div>
  );
}
