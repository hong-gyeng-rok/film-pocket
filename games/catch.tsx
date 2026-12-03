"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { clamp } from "@/lib/rng";
import { INK, LCD, MID, blitFit } from "@/lib/dmg";
import { CATCH } from "@/lib/glyphs";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type Drop = { x: number; y: number; vy: number; kind: "peach" | "persimmon" | "bomb"; points: number };
type World = {
  basket: number;
  drops: Drop[];
  spawn: number;
  score: number;
  lives: number;
  dead: boolean;
  reported: boolean;
  started: boolean;
};

export function CatchGame({ paused, onScore, onRestart }: GameProps) {
  const worldRef = useRef<World | null>(null);
  const scoreRef = useLatest(onScore);
  const [ui, setUi] = useState({ score: 0, dead: false, started: false });

  const canvasRef = useGameCanvas(paused, ({ ctx, w, h, dt, running, input }) => {
    let world = worldRef.current;
    if (!world) {
      world = { basket: w / 2, drops: [], spawn: 0.2, score: 0, lives: 3, dead: false, reported: false, started: false };
      worldRef.current = world;
    }
    const basketW = Math.max(78, w * 0.24);
    if (running && !world.dead) {
      if (input.down) {
        world.basket = clamp(input.x, basketW / 2, w - basketW / 2);
        world.started = true;
      }
      if (input.keys.has("ArrowLeft")) world.basket = clamp(world.basket - 280 * dt, basketW / 2, w - basketW / 2);
      if (input.keys.has("ArrowRight")) world.basket = clamp(world.basket + 280 * dt, basketW / 2, w - basketW / 2);
      if (world.started) {
        world.spawn -= dt;
        if (world.spawn <= 0) {
          world.spawn = Math.max(0.35, 0.9 - world.score * 0.012);
          const roll = Math.random();
          const kind = roll < 0.16 ? "bomb" : roll < 0.5 ? "persimmon" : "peach";
          world.drops.push({
            x: 24 + Math.random() * (w - 48),
            y: -20,
            vy: 150 + world.score * 3 + Math.random() * 40,
            kind,
            points: kind === "persimmon" ? 2 : 1,
          });
        }
        const by = h - 46;
        for (const drop of world.drops) {
          drop.y += drop.vy * dt;
          const caught = drop.y > by - 8 && drop.y < by + 24 && Math.abs(drop.x - world.basket) < basketW / 2;
          if (caught) {
            drop.y = h + 100;
            if (drop.kind === "bomb") {
              world.lives -= 1;
              fx("fail");
            } else {
              world.score += drop.points;
              scoreRef.current(world.score);
              fx("score");
              setUi({ score: world.score, dead: false, started: true });
            }
          } else if (drop.y > h - 10 && drop.kind !== "bomb") {
            drop.y = h + 100;
            world.lives -= 1;
            fx("hit");
          }
        }
        world.drops = world.drops.filter((drop) => drop.y < h + 40);
        if (world.lives <= 0) world.dead = true;
      }
      if (world.dead && !world.reported) {
        world.reported = true;
        setUi({ score: world.score, dead: true, started: true });
      }
    }

    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);
    for (const drop of world.drops) {
      const sprite = drop.kind === "bomb" ? CATCH.bomb : drop.kind === "persimmon" ? CATCH.persimmon : CATCH.peach;
      blitFit(ctx, sprite, drop.x, drop.y - 14, 32);
    }
    ctx.fillStyle = INK;
    ctx.fillRect(world.basket - basketW / 2, h - 42, basketW, 16);
    ctx.fillStyle = MID;
    ctx.fillRect(world.basket - 10, h - 56, 20, 16);
    ctx.fillStyle = INK;
    ctx.font = "700 18px Galmuri11, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`${world.score}`, 16, 36);
    ctx.textAlign = "right";
    ctx.fillText(`목숨 ${world.lives}`, w - 16, 36);
  });

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="과일받기. 바구니를 드래그하세요" />
      {!ui.started && !ui.dead ? <Hint>바구니를 드래그해 받으세요. 폭탄은 피하세요</Hint> : null}
      {ui.dead ? <ResultCard title="바구니가 비었어요" detail={`${ui.score}점`} onRestart={onRestart} /> : null}
    </div>
  );
}
