"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { clamp } from "@/lib/rng";
import { INK, LCD, MID, SOFT, blitFit } from "@/lib/dmg";
import { ACTORS } from "@/lib/glyphs";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type Obs = { ang: number; len: number; rad: number; scored: boolean };
type World = {
  player: number;
  target: number;
  obs: Obs[];
  spawn: number;
  score: number;
  dead: boolean;
  reported: boolean;
  started: boolean;
  time: number;
};

function angDiff(a: number, b: number) {
  let d = Math.abs(a - b) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
}

export function HexGame({ paused, onScore, onRestart }: GameProps) {
  const worldRef = useRef<World | null>(null);
  const scoreRef = useLatest(onScore);
  const [ui, setUi] = useState({ score: 0, dead: false, started: false });

  const canvasRef = useGameCanvas(paused, ({ ctx, w, h, dt, running, input }) => {
    let world = worldRef.current;
    if (!world) {
      world = { player: -Math.PI / 2, target: -Math.PI / 2, obs: [], spawn: 0.4, score: 0, dead: false, reported: false, started: false, time: 0 };
      worldRef.current = world;
    }
    const cx = w / 2;
    const cy = h * 0.48;
    const pr = Math.min(w, h) * 0.28;
    if (running && !world.dead) {
      if (input.pressed || input.key === "ArrowLeft" || input.key === "ArrowRight") {
        const left = input.key === "ArrowLeft" || (input.pressed && input.x < w / 2);
        const right = input.key === "ArrowRight" || (input.pressed && input.x >= w / 2);
        if (left && !right) world.target -= Math.PI / 3;
        if (right && !left) world.target += Math.PI / 3;
        world.started = true;
        fx("tap");
      }
      let diff = world.target - world.player;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      world.player += clamp(diff, -9 * dt, 9 * dt);
      if (world.started) {
        world.time += dt;
        const approach = 78 + world.score * 2.2;
        world.spawn -= dt;
        if (world.spawn <= 0) {
          world.spawn = Math.max(0.38, 0.95 - world.score * 0.02);
          const count = world.score > 8 && Math.random() < 0.4 ? 2 : 1;
          for (let i = 0; i < count; i += 1) {
            world.obs.push({
              ang: Math.random() * Math.PI * 2,
              len: 0.55 + Math.random() * 0.85,
              rad: Math.min(w, h) * 0.52,
              scored: false,
            });
          }
        }
        for (const obs of world.obs) {
          obs.rad -= approach * dt;
          if (!obs.scored && obs.rad < pr - 18) {
            obs.scored = true;
            world.score += 1;
            scoreRef.current(world.score);
            fx("score");
            setUi({ score: world.score, dead: false, started: true });
          }
          if (Math.abs(obs.rad - pr) < 14 && angDiff(obs.ang, world.player) < obs.len / 2 + 0.16) {
            world.dead = true;
          }
        }
        world.obs = world.obs.filter((obs) => obs.rad > 8);
      }
      if (world.dead && !world.reported) {
        world.reported = true;
        fx("fail");
        setUi({ score: world.score, dead: true, started: true });
      }
    }

    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(world.time * 0.25);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (Math.PI * 2 * i) / 6;
      const x = Math.cos(a) * pr * 0.42;
      const y = Math.sin(a) * pr * 0.42;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = SOFT;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, pr, 0, Math.PI * 2);
    ctx.stroke();
    for (const obs of world.obs) {
      ctx.strokeStyle = MID;
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.arc(cx, cy, obs.rad, obs.ang - obs.len / 2, obs.ang + obs.len / 2);
      ctx.stroke();
    }
    blitFit(ctx, ACTORS.face, cx + Math.cos(world.player) * pr, cy + Math.sin(world.player) * pr, 22);
    ctx.fillStyle = INK;
    ctx.font = "700 28px Galmuri11, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(world.score), w / 2, 46);
  });

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="육각회피. 화면 왼쪽이나 오른쪽을 탭하세요" />
      {!ui.started && !ui.dead ? <Hint>왼쪽·오른쪽을 탭해 한 칸 회전</Hint> : null}
      {ui.dead ? <ResultCard title="벽에 닿았어요" detail={`${ui.score}칸을 피했어요`} onRestart={onRestart} /> : null}
    </div>
  );
}
