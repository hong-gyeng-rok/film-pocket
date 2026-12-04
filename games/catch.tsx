"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { clamp } from "@/lib/rng";
import { INK, LCD, MID, SOFT, blitFit, pixelDisc, pixelSquare } from "@/lib/dmg";
import { CATCH } from "@/lib/glyphs";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type Drop = { x: number; y: number; vy: number; kind: "peach" | "persimmon" | "gold" | "bomb"; points: number };
type Pop = { x: number; y: number; text: string; life: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number };
type World = {
  basket: number;
  drops: Drop[];
  pops: Pop[];
  sparks: Spark[];
  spawn: number;
  score: number;
  combo: number;
  maxCombo: number;
  lives: number;
  shake: number;
  dead: boolean;
  reported: boolean;
  started: boolean;
};

export function CatchGame({ paused, onScore, onRestart }: GameProps) {
  const worldRef = useRef<World | null>(null);
  const scoreRef = useLatest(onScore);
  const [ui, setUi] = useState({ score: 0, maxCombo: 0, dead: false, started: false });

  const canvasRef = useGameCanvas(paused, ({ ctx, w, h, dt, running, input }) => {
    let world = worldRef.current;
    if (!world) {
      world = {
        basket: w / 2,
        drops: [],
        pops: [],
        sparks: [],
        spawn: 0.25,
        score: 0,
        combo: 0,
        maxCombo: 0,
        lives: 3,
        shake: 0,
        dead: false,
        reported: false,
        started: false,
      };
      worldRef.current = world;
    }
    const basketW = Math.max(78, w * 0.24);
    const mult = world.combo >= 10 ? 3 : world.combo >= 5 ? 2 : 1;

    if (running) {
      for (const p of world.pops) {
        p.y -= 42 * dt;
        p.life -= dt;
      }
      world.pops = world.pops.filter((p) => p.life > 0);
      for (const s of world.sparks) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 260 * dt;
        s.life -= dt;
      }
      world.sparks = world.sparks.filter((s) => s.life > 0);
      if (world.shake > 0) world.shake = Math.max(0, world.shake - dt);

      if (!world.dead) {
        if (input.down) {
          world.basket = clamp(input.x, basketW / 2, w - basketW / 2);
          if (!world.started) {
            world.started = true;
            setUi({ score: world.score, maxCombo: world.maxCombo, dead: false, started: true });
          }
        }
        if (input.keys.has("ArrowLeft")) {
          world.basket = clamp(world.basket - 320 * dt, basketW / 2, w - basketW / 2);
          if (!world.started) {
            world.started = true;
            setUi({ score: world.score, maxCombo: world.maxCombo, dead: false, started: true });
          }
        }
        if (input.keys.has("ArrowRight")) {
          world.basket = clamp(world.basket + 320 * dt, basketW / 2, w - basketW / 2);
          if (!world.started) {
            world.started = true;
            setUi({ score: world.score, maxCombo: world.maxCombo, dead: false, started: true });
          }
        }
        if (world.started) {
          world.spawn -= dt;
          if (world.spawn <= 0) {
            world.spawn = Math.max(0.32, 0.88 - world.score * 0.006);
            const roll = Math.random();
            const kind: Drop["kind"] =
              roll < 0.07 ? "gold" : roll < 0.24 ? "bomb" : roll < 0.56 ? "persimmon" : "peach";
            world.drops.push({
              x: 24 + Math.random() * (w - 48),
              y: -20,
              vy: (kind === "gold" ? 230 : 155) + Math.min(180, world.score * 1.8) + Math.random() * 40,
              kind,
              points: kind === "gold" ? 5 : kind === "persimmon" ? 2 : 1,
            });
          }
          const by = h - 46;
          for (const drop of world.drops) {
            drop.y += drop.vy * dt;
            const caught = drop.y > by - 8 && drop.y < by + 24 && Math.abs(drop.x - world.basket) < basketW / 2 + 6;
            if (caught) {
              drop.y = h + 100;
              if (drop.kind === "bomb") {
                world.lives -= 1;
                world.combo = 0;
                world.shake = 0.22;
                world.pops.push({ x: drop.x, y: by - 16, text: "펑!", life: 0.7 });
                for (let i = 0; i < 10; i += 1) {
                  const ang = Math.random() * Math.PI * 2;
                  world.sparks.push({ x: drop.x, y: by, vx: Math.cos(ang) * 120, vy: Math.sin(ang) * 120 - 40, life: 0.38 });
                }
                fx("fail");
              } else {
                world.combo += 1;
                world.maxCombo = Math.max(world.maxCombo, world.combo);
                const curMult = world.combo >= 10 ? 3 : world.combo >= 5 ? 2 : 1;
                const gain = drop.points * curMult;
                world.score += gain;
                let healed = false;
                if (drop.kind === "gold" && world.lives < 3) {
                  world.lives += 1;
                  healed = true;
                }
                scoreRef.current(world.score);
                fx(drop.kind === "gold" ? "win" : "score");
                world.pops.push({
                  x: drop.x,
                  y: by - 16,
                  text: healed ? `+${gain} ♥` : curMult > 1 ? `+${gain} ×${curMult}` : `+${gain}`,
                  life: 0.7,
                });
                for (let i = 0; i < 6; i += 1) {
                  const ang = -Math.PI * Math.random();
                  world.sparks.push({ x: drop.x, y: by - 6, vx: Math.cos(ang) * 80, vy: Math.sin(ang) * 90 - 20, life: 0.3 });
                }
                setUi({ score: world.score, maxCombo: world.maxCombo, dead: false, started: true });
              }
            } else if (drop.y > h - 10 && drop.kind !== "bomb") {
              drop.y = h + 100;
              if (drop.kind !== "gold") {
                world.lives -= 1;
                world.combo = 0;
                world.shake = 0.14;
                world.pops.push({ x: drop.x, y: h - 26, text: "놓침", life: 0.65 });
                fx("hit");
              }
            }
          }
          world.drops = world.drops.filter((drop) => drop.y < h + 40);
          if (world.lives <= 0) world.dead = true;
        }
        if (world.dead && !world.reported) {
          world.reported = true;
          setUi({ score: world.score, maxCombo: world.maxCombo, dead: true, started: true });
        }
      }
    }

    ctx.save();
    if (world.shake > 0) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);

    // Subtle ground
    ctx.fillStyle = SOFT;
    ctx.fillRect(0, h - 22, w, 22);
    ctx.fillStyle = MID;
    ctx.fillRect(0, h - 22, w, 3);

    for (const drop of world.drops) {
      if (drop.kind === "gold") {
        pixelDisc(ctx, drop.x, drop.y - 14, 15, INK);
        pixelDisc(ctx, drop.x, drop.y - 14, 10, LCD);
        blitFit(ctx, CATCH.persimmon, drop.x, drop.y - 14, 22);
      } else {
        const sprite = drop.kind === "bomb" ? CATCH.bomb : drop.kind === "persimmon" ? CATCH.persimmon : CATCH.peach;
        blitFit(ctx, sprite, drop.x, drop.y - 14, 32);
      }
    }

    // Basket with rim and weave detail
    ctx.fillStyle = INK;
    ctx.fillRect(world.basket - basketW / 2, h - 42, basketW, 18);
    ctx.fillStyle = SOFT;
    ctx.fillRect(world.basket - basketW / 2 + 4, h - 38, basketW - 8, 4);
    ctx.fillStyle = MID;
    ctx.fillRect(world.basket - 12, h - 54, 24, 12);
    ctx.fillStyle = LCD;
    ctx.fillRect(world.basket - 8, h - 50, 16, 6);

    for (const s of world.sparks) {
      pixelSquare(ctx, s.x, s.y, 4, INK);
    }

    ctx.fillStyle = INK;
    ctx.font = "700 13px Galmuri11, sans-serif";
    ctx.textAlign = "center";
    for (const pop of world.pops) {
      ctx.fillText(pop.text, pop.x, pop.y);
    }

    // HUD
    ctx.fillStyle = INK;
    ctx.font = "700 18px Galmuri11, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`${world.score}`, 16, 34);
    if (world.combo >= 2) {
      ctx.textAlign = "center";
      ctx.font = "700 14px Galmuri11, sans-serif";
      ctx.fillText(`콤보 ${world.combo}${mult > 1 ? ` (×${mult})` : ""}`, w / 2, 34);
    }
    ctx.textAlign = "right";
    ctx.font = "700 16px Galmuri11, sans-serif";
    ctx.fillText("♥".repeat(Math.max(0, world.lives)) + "♡".repeat(Math.max(0, 3 - world.lives)), w - 16, 34);
    ctx.restore();
  });

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="과일받기. 바구니를 드래그하세요" />
      {!ui.started && !ui.dead ? <Hint>과일을 연속으로 받아 콤보 배율을 올리세요</Hint> : null}
      {ui.dead ? (
        <ResultCard
          title="바구니가 비었어요"
          detail={`${ui.score}점${ui.maxCombo >= 5 ? ` · 최대 ${ui.maxCombo}콤보` : ""}`}
          onRestart={onRestart}
        />
      ) : null}
    </div>
  );
}
