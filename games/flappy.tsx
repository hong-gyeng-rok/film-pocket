"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { INK, LCD, MID, SOFT, blitFit, pixelDisc, pixelSquare } from "@/lib/dmg";
import { ACTORS } from "@/lib/glyphs";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type Pipe = { x: number; gapY: number; gap: number; scored: boolean; bonusY: number | null; bonusTaken: boolean };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; size: number };
type Pop = { x: number; y: number; text: string; life: number };
type World = {
  y: number;
  vy: number;
  pipes: Pipe[];
  sparks: Spark[];
  pops: Pop[];
  score: number;
  rings: number;
  dead: boolean;
  reported: boolean;
  started: boolean;
  since: number;
  shake: number;
  pipeCount: number;
};

function medalFor(score: number) {
  if (score >= 40) return "필름 마스터";
  if (score >= 25) return "금메달";
  if (score >= 12) return "은메달";
  if (score >= 5) return "동메달";
  return "";
}

export function FlappyGame({ paused, onScore, onRestart }: GameProps) {
  const worldRef = useRef<World | null>(null);
  const scoreRef = useLatest(onScore);
  const [ui, setUi] = useState({ score: 0, rings: 0, dead: false, started: false });

  const canvasRef = useGameCanvas(paused, ({ ctx, w, h, dt, running, input }) => {
    let world = worldRef.current;
    if (!world) {
      world = {
        y: h * 0.45,
        vy: 0,
        pipes: [],
        sparks: [],
        pops: [],
        score: 0,
        rings: 0,
        dead: false,
        reported: false,
        started: false,
        since: 0,
        shake: 0,
        pipeCount: 0,
      };
      worldRef.current = world;
    }

    const bx = w * 0.28;
    const br = 14;

    if (running) {
      for (const s of world.sparks) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 320 * dt;
        s.life -= dt;
      }
      world.sparks = world.sparks.filter((s) => s.life > 0);
      for (const pop of world.pops) {
        pop.y -= 36 * dt;
        pop.life -= dt;
      }
      world.pops = world.pops.filter((p) => p.life > 0);
      if (world.shake > 0) world.shake = Math.max(0, world.shake - dt);

      if (!world.dead) {
        const flap = input.pressed || input.key === " " || input.key === "ArrowUp";
        if (flap) {
          if (!world.started) setUi({ score: 0, rings: 0, dead: false, started: true });
          world.started = true;
          world.vy = -425;
          fx("tap");
          for (let i = 0; i < 4; i += 1) {
            world.sparks.push({
              x: bx - 10,
              y: world.y + 6,
              vx: -50 - Math.random() * 60,
              vy: 20 + Math.random() * 80,
              life: 0.28 + Math.random() * 0.14,
              size: 4,
            });
          }
        }
        if (world.started) {
          world.vy += 1460 * dt;
          world.y += world.vy * dt;
          world.since += dt;
          const speed = Math.min(285, 168 + world.score * 4.5);
          const gap = Math.max(118, Math.min(186, h * 0.3 - Math.min(24, world.score * 0.7)));
          const last = world.pipes[world.pipes.length - 1];
          if (!last || last.x < w - 224) {
            const margin = 64;
            const gapY = margin + Math.random() * Math.max(20, h - gap - margin * 2 - 28);
            world.pipeCount += 1;
            const hasBonus = world.pipeCount % 2 === 0;
            const bonusY = hasBonus ? gapY + gap * (0.28 + Math.random() * 0.44) : null;
            world.pipes.push({ x: w + 20, gapY, gap, scored: false, bonusY, bonusTaken: false });
          }
          for (const pipe of world.pipes) pipe.x -= speed * dt;
          world.pipes = world.pipes.filter((pipe) => pipe.x > -80);

          if (world.y > h - 28 - br || world.y < br + 4) world.dead = true;
          for (const pipe of world.pipes) {
            const hitX = bx + br > pipe.x && bx - br < pipe.x + 62;
            const inGap = world.y - br > pipe.gapY && world.y + br < pipe.gapY + pipe.gap;
            if (hitX && !inGap) world.dead = true;
            if (pipe.bonusY != null && !pipe.bonusTaken) {
              const rx = pipe.x + 31;
              if (Math.hypot(bx - rx, world.y - pipe.bonusY) < br + 12) {
                pipe.bonusTaken = true;
                world.score += 2;
                world.rings += 1;
                fx("win");
                scoreRef.current(world.score);
                world.pops.push({ x: rx, y: pipe.bonusY - 12, text: "+2", life: 0.7 });
                for (let i = 0; i < 8; i += 1) {
                  const ang = (Math.PI * 2 * i) / 8;
                  world.sparks.push({
                    x: rx,
                    y: pipe.bonusY,
                    vx: Math.cos(ang) * 90,
                    vy: Math.sin(ang) * 90,
                    life: 0.35,
                    size: 4,
                  });
                }
                setUi({ score: world.score, rings: world.rings, dead: false, started: true });
              }
            }
            if (!pipe.scored && pipe.x + 62 < bx) {
              pipe.scored = true;
              world.score += 1;
              fx("score");
              scoreRef.current(world.score);
              setUi({ score: world.score, rings: world.rings, dead: false, started: true });
            }
          }
          if (world.dead && !world.reported) {
            world.reported = true;
            world.shake = 0.22;
            fx("fail");
            for (let i = 0; i < 12; i += 1) {
              const ang = Math.random() * Math.PI * 2;
              const spd = 60 + Math.random() * 140;
              world.sparks.push({ x: bx, y: world.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 40, life: 0.45, size: 5 });
            }
            setUi({ score: world.score, rings: world.rings, dead: true, started: true });
          }
        } else {
          world.since += dt;
          world.y = h * 0.45 + Math.sin(world.since * 4) * 6;
        }
      }
    }

    ctx.save();
    if (world.shake > 0) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);

    // Distant clouds
    ctx.fillStyle = SOFT;
    for (let i = 0; i < 4; i += 1) {
      const cx = ((i * 130 - world.since * 10) % (w + 90) + w + 90) % (w + 90) - 45;
      const cy = 54 + (i % 2) * 34;
      ctx.fillRect(cx, cy, 42, 10);
      ctx.fillRect(cx + 8, cy - 6, 24, 6);
    }

    // Parallax buildings
    for (let i = 0; i < 7; i += 1) {
      const bw = w / 7;
      const bh = 36 + ((i * 37) % 68);
      ctx.fillRect(i * (bw + 8) - ((world.since * 20) % (bw + 8)), h - 28 - bh, bw, bh);
    }

    // Pipes with caps + bonus film rings
    for (const pipe of world.pipes) {
      ctx.fillStyle = INK;
      ctx.fillRect(pipe.x, 0, 62, pipe.gapY);
      ctx.fillRect(pipe.x - 4, Math.max(0, pipe.gapY - 12), 70, 12);
      const bottomY = pipe.gapY + pipe.gap;
      ctx.fillRect(pipe.x, bottomY, 62, h - bottomY);
      ctx.fillRect(pipe.x - 4, bottomY, 70, 12);
      ctx.fillStyle = MID;
      ctx.fillRect(pipe.x + 8, 0, 8, Math.max(0, pipe.gapY - 12));
      ctx.fillRect(pipe.x + 8, bottomY + 12, 8, h);
      if (pipe.bonusY != null && !pipe.bonusTaken) {
        const rx = pipe.x + 31;
        const bob = Math.sin(world.since * 6 + pipe.x * 0.05) * 3;
        pixelDisc(ctx, rx, pipe.bonusY + bob, 10, INK);
        pixelDisc(ctx, rx, pipe.bonusY + bob, 6, LCD);
        pixelSquare(ctx, rx, pipe.bonusY + bob, 4, MID);
      }
    }

    // Scrolling ground strip
    ctx.fillStyle = INK;
    ctx.fillRect(0, h - 28, w, 4);
    ctx.fillStyle = MID;
    ctx.fillRect(0, h - 24, w, 24);
    ctx.fillStyle = SOFT;
    const stride = 24;
    const offset = (world.since * 168) % stride;
    for (let x = -stride; x < w + stride; x += stride) {
      ctx.fillRect(x - offset, h - 20, 10, 6);
    }

    // Sparks
    for (const s of world.sparks) {
      pixelSquare(ctx, s.x, s.y, s.size, s.life > 0.18 ? INK : MID);
    }

    // Bird
    ctx.save();
    ctx.translate(bx, world.y);
    ctx.rotate(Math.max(-0.55, Math.min(0.95, world.vy / 650)));
    blitFit(ctx, ACTORS.bird, 0, 0, 36);
    ctx.restore();

    // Floating score popups
    ctx.fillStyle = INK;
    ctx.font = "700 14px Galmuri11, sans-serif";
    ctx.textAlign = "center";
    for (const pop of world.pops) {
      ctx.fillText(pop.text, pop.x, pop.y);
    }

    // HUD Score
    ctx.fillStyle = INK;
    ctx.font = "700 28px Galmuri11, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(world.score), w / 2, 46);
    ctx.restore();
  });

  const medal = medalFor(ui.score);

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="탭플라이. 탭하거나 스페이스로 날아요" />
      {!ui.started && !ui.dead ? <Hint>탭해서 날고 링(+2)을 챙기세요</Hint> : null}
      {ui.dead ? (
        <ResultCard
          title={medal ? `${medal}!` : "떨어졌어요"}
          detail={`${ui.score}점${ui.rings > 0 ? ` · 링 ${ui.rings}개` : ""}`}
          onRestart={onRestart}
        />
      ) : null}
    </div>
  );
}
