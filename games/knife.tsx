"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { INK, LCD, MID, SOFT } from "@/lib/dmg";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type World = {
  rot: number;
  time: number;
  knives: number[];
  flying: boolean;
  fy: number;
  score: number;
  stage: number;
  need: number;
  stuck: number;
  dead: boolean;
  reported: boolean;
  started: boolean;
  flash: number;
};

function norm(angle: number) {
  let value = angle;
  while (value > Math.PI) value -= Math.PI * 2;
  while (value < -Math.PI) value += Math.PI * 2;
  return value;
}

export function KnifeGame({ paused, onScore, onRestart }: GameProps) {
  const worldRef = useRef<World | null>(null);
  const scoreRef = useLatest(onScore);
  const [ui, setUi] = useState({ score: 0, dead: false, started: false });

  const canvasRef = useGameCanvas(paused, ({ ctx, w, h, dt, running, input }) => {
    let world = worldRef.current;
    if (!world) {
      world = { rot: 0, time: 0, knives: [], flying: false, fy: 0, score: 0, stage: 1, need: 6, stuck: 0, dead: false, reported: false, started: false, flash: 0 };
      worldRef.current = world;
    }
    const cx = w / 2;
    const cy = h * 0.38;
    const radius = Math.min(w, h) * 0.16;
    if (running && !world.dead) {
      world.time += dt;
      const spin = (1.3 + world.stage * 0.28) * (Math.sin(world.time * 0.85) > 0.2 ? 1 : -1);
      world.rot += spin * dt;
      if ((input.pressed || input.key === " ") && !world.flying) {
        world.flying = true;
        world.fy = h - 70;
        world.started = true;
        fx("tap");
        setUi((prev) => ({ ...prev, started: true }));
      }
      if (world.flying) {
        world.fy -= 920 * dt;
        if (world.fy <= cy + radius + 28) {
          world.flying = false;
          const local = norm(Math.PI - world.rot);
          const hit = world.knives.some((knife) => Math.abs(norm(knife - local)) < 0.22);
          if (hit) world.dead = true;
          else {
            world.knives.push(local);
            world.stuck += 1;
            world.score += 1;
            scoreRef.current(world.score);
            fx("hit");
            setUi({ score: world.score, dead: false, started: true });
            if (world.stuck >= world.need) {
              world.stage += 1;
              world.need = 5 + world.stage;
              world.stuck = 0;
              world.knives = [];
              world.flash = 0.4;
              fx("win");
            }
          }
        }
      }
      if (world.flash > 0) world.flash -= dt;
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
    ctx.rotate(world.rot);
    ctx.lineWidth = 6;
    ctx.strokeStyle = world.flash > 0 ? LCD : INK;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = MID;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(8, radius * 0.72), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    for (const knife of world.knives) {
      ctx.save();
      ctx.rotate(knife);
      ctx.beginPath();
      ctx.moveTo(0, -radius);
      ctx.lineTo(0, -radius - 36);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    if (world.flying) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, world.fy);
      ctx.lineTo(cx, world.fy + 36);
      ctx.stroke();
    } else if (!world.dead) {
      ctx.strokeStyle = SOFT;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, h - 78);
      ctx.lineTo(cx, h - 42);
      ctx.stroke();
    }
    ctx.fillStyle = INK;
    ctx.font = "700 18px Galmuri11, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${world.score}  ·  ${world.stage}단계 ${world.stuck}/${world.need}`, w / 2, 40);
  });

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="나이프. 탭해서 칼날을 꽂으세요" />
      {!ui.started && !ui.dead ? <Hint>탭해서 칼날을 꽂으세요</Hint> : null}
      {ui.dead ? <ResultCard title="칼이 부딪혔어요" detail={`${ui.score}자루`} onRestart={onRestart} /> : null}
    </div>
  );
}
