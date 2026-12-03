"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { INK, LCD, MID, blitFit } from "@/lib/dmg";
import { ACTORS } from "@/lib/glyphs";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type World = {
  angle: number;
  jump: number;
  score: number;
  dead: boolean;
  reported: boolean;
  started: boolean;
  inDanger: boolean;
  cleared: boolean;
};

export function RopeGame({ paused, onScore, onRestart }: GameProps) {
  const worldRef = useRef<World | null>(null);
  const scoreRef = useLatest(onScore);
  const [ui, setUi] = useState({ score: 0, dead: false, started: false });

  const canvasRef = useGameCanvas(paused, ({ ctx, w, h, dt, running, input }) => {
    let world = worldRef.current;
    if (!world) {
      world = { angle: 0, jump: 0, score: 0, dead: false, reported: false, started: false, inDanger: false, cleared: false };
      worldRef.current = world;
    }
    if (running && !world.dead) {
      const tap = input.pressed || input.key === " " || input.key === "ArrowUp";
      if (tap && world.jump <= 0) {
        world.jump = 0.38;
        world.started = true;
        fx("tap");
        setUi((prev) => ({ ...prev, started: true }));
      }
      if (world.started) {
        const speed = 2.15 + world.score * 0.085;
        world.angle += speed * dt;
        if (world.jump > 0) world.jump -= dt;
        const s = Math.sin(world.angle);
        const danger = s < -0.78;
        const lifted = world.jump > 0.04;
        if (danger && !lifted) world.dead = true;
        if (danger && !world.inDanger) {
          world.inDanger = true;
          world.cleared = lifted;
        }
        if (!danger && world.inDanger) {
          if (world.cleared) {
            world.score += 1;
            scoreRef.current(world.score);
            fx("score");
            setUi({ score: world.score, dead: false, started: true });
          }
          world.inDanger = false;
        }
      }
      if (world.dead && !world.reported) {
        world.reported = true;
        fx("fail");
        setUi({ score: world.score, dead: true, started: true });
      }
    }

    const ground = h * 0.78;
    const lift = world.jump > 0 ? Math.sin((1 - world.jump / 0.38) * Math.PI) * 78 : 0;
    const s = Math.sin(world.angle);
    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(w * 0.16, ground - 120);
    ctx.quadraticCurveTo(w / 2, ground - 120 + (1 - s) * 150, w * 0.84, ground - 120);
    ctx.stroke();
    const py = ground - 78 - lift;
    blitFit(ctx, ACTORS.face, w / 2, py, 32);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w / 2, py + 16);
    ctx.lineTo(w / 2, py + 58);
    ctx.moveTo(w / 2, py + 28);
    ctx.lineTo(w / 2 - 18, py + 46);
    ctx.moveTo(w / 2, py + 28);
    ctx.lineTo(w / 2 + 18, py + 46);
    ctx.moveTo(w / 2, py + 58);
    ctx.lineTo(w / 2 - (lift > 10 ? 8 : 14), py + 86);
    ctx.moveTo(w / 2, py + 58);
    ctx.lineTo(w / 2 + (lift > 10 ? 8 : 14), py + 86);
    ctx.stroke();
    ctx.fillStyle = MID;
    ctx.fillRect(0, ground, w, h - ground);
    ctx.fillStyle = INK;
    ctx.font = "700 28px Galmuri11, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(world.score), w / 2, 48);
  });

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="줄넘기. 줄이 내려오기 전에 탭하세요" />
      {!ui.started && !ui.dead ? <Hint>줄이 발밑에 오기 전에 탭</Hint> : null}
      {ui.dead ? <ResultCard title="줄에 걸렸어요" detail={`${ui.score}번 넘었어요`} onRestart={onRestart} /> : null}
    </div>
  );
}
