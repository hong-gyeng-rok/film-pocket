"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { INK, LCD, MID, SOFT } from "@/lib/dmg";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type Block = { x: number; y: number; w: number; perfect?: boolean };
type Cut = { x: number; y: number; w: number; vy: number; vx: number; life: number };
type World = {
  baseW: number;
  blocks: Block[];
  cuts: Cut[];
  x: number;
  w: number;
  dir: number;
  y: number;
  camera: number;
  speed: number;
  score: number;
  combo: number;
  maxCombo: number;
  dead: boolean;
  reported: boolean;
  started: boolean;
  flash: number;
  pulseY: number;
  banner: string;
};

const HEIGHT = 26;

export function StackGame({ paused, onScore, onRestart }: GameProps) {
  const worldRef = useRef<World | null>(null);
  const scoreRef = useLatest(onScore);
  const [ui, setUi] = useState({ score: 0, maxCombo: 0, dead: false, started: false });

  const canvasRef = useGameCanvas(paused, ({ ctx, w, h, dt, running, input }) => {
    let world = worldRef.current;
    if (!world) {
      const baseW = Math.min(168, w * 0.46);
      world = {
        baseW,
        blocks: [{ x: (w - baseW) / 2, y: 0, w: baseW }],
        cuts: [],
        x: (w - baseW) / 2,
        w: baseW,
        dir: 1,
        y: HEIGHT,
        camera: 0,
        speed: 160,
        score: 0,
        combo: 0,
        maxCombo: 0,
        dead: false,
        reported: false,
        started: false,
        flash: 0,
        pulseY: 0,
        banner: "",
      };
      worldRef.current = world;
    }

    if (running) {
      const targetCam = Math.max(0, world.y - h * 0.62);
      world.camera += (targetCam - world.camera) * Math.min(1, dt * 8);

      for (const cut of world.cuts) {
        cut.vy += 860 * dt;
        cut.y -= cut.vy * dt;
        cut.x += cut.vx * dt;
        cut.life -= dt;
      }
      world.cuts = world.cuts.filter((c) => c.life > 0);
      if (world.flash > 0) world.flash = Math.max(0, world.flash - dt);

      if (!world.dead) {
        world.x += world.dir * world.speed * dt;
        if (world.x < 8) {
          world.x = 8;
          world.dir = 1;
        }
        if (world.x + world.w > w - 8) {
          world.x = w - 8 - world.w;
          world.dir = -1;
        }
        const place = input.pressed || input.key === " " || input.key === "ArrowDown";
        if (place) {
          world.started = true;
          const prev = world.blocks[world.blocks.length - 1];
          const left = Math.max(world.x, prev.x);
          const right = Math.min(world.x + world.w, prev.x + prev.w);
          const overlap = right - left;
          const perfect = Math.abs(world.x - prev.x) < 6;
          if (perfect) {
            world.x = prev.x;
            world.combo += 1;
            world.maxCombo = Math.max(world.maxCombo, world.combo);
            let grown = false;
            if (world.combo >= 3 && world.w < world.baseW) {
              const grow = Math.min(10, world.baseW - world.w);
              world.w += grow;
              world.x = Math.max(8, Math.min(w - 8 - world.w, world.x - grow / 2));
              grown = true;
            }
            world.banner = grown ? `완벽 ×${world.combo} · 확장!` : world.combo > 1 ? `완벽 ×${world.combo}` : "완벽";
            world.flash = 0.45;
            world.pulseY = world.y;
            fx(world.combo >= 3 ? "win" : "score");
          } else if (overlap <= 2) {
            world.cuts.push({ x: world.x, y: world.y, w: world.w, vy: 20, vx: world.dir * 35, life: 0.9 });
            world.dead = true;
          } else {
            const cutW = world.w - overlap;
            if (world.x < prev.x) {
              world.cuts.push({ x: world.x, y: world.y, w: cutW, vy: 10, vx: -42, life: 0.8 });
            } else {
              world.cuts.push({ x: right, y: world.y, w: cutW, vy: 10, vx: 42, life: 0.8 });
            }
            world.x = left;
            world.w = overlap;
            world.combo = 0;
            fx("tap");
          }
          if (!world.dead) {
            world.blocks.push({ x: world.x, y: world.y, w: world.w, perfect });
            world.score += perfect && world.combo >= 3 ? 2 : 1;
            scoreRef.current(world.score);
            world.y += HEIGHT;
            world.speed = Math.min(430, 160 + world.blocks.length * 12);
            setUi({ score: world.score, maxCombo: world.maxCombo, dead: false, started: true });
          }
        }
        if (world.dead && !world.reported) {
          world.reported = true;
          fx("fail");
          setUi({ score: world.score, maxCombo: world.maxCombo, dead: true, started: true });
        }
      }
    }

    const camera = world.camera;
    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);

    // Subtle elevation markers
    ctx.fillStyle = SOFT;
    ctx.font = "700 10px Galmuri11, sans-serif";
    ctx.textAlign = "left";
    for (let floor = 5; floor < world.blocks.length + 12; floor += 5) {
      const fy = h - 36 - (floor * HEIGHT - camera);
      if (fy < 40 || fy > h - 10) continue;
      ctx.fillRect(8, fy + HEIGHT - 2, w - 16, 1);
      ctx.fillText(`${floor}F`, 10, fy + HEIGHT - 5);
    }

    // Stacked blocks
    world.blocks.forEach((block, index) => {
      const y = h - 36 - (block.y - camera);
      if (y > h + HEIGHT || y < -HEIGHT) return;
      ctx.fillStyle = index % 2 === 0 ? INK : MID;
      ctx.fillRect(block.x, y, block.w, HEIGHT - 3);
      if (block.perfect) {
        ctx.fillStyle = SOFT;
        ctx.fillRect(block.x + 3, y + 3, Math.max(0, block.w - 6), 3);
      }
    });

    // Falling trimmed pieces
    for (const cut of world.cuts) {
      const cy = h - 36 - (cut.y - camera);
      ctx.fillStyle = MID;
      ctx.fillRect(cut.x, cy, cut.w, HEIGHT - 3);
    }

    // Active moving block
    if (!world.dead) {
      const y = h - 36 - (world.y - camera);
      ctx.fillStyle = INK;
      ctx.fillRect(world.x, y, world.w, HEIGHT - 3);
      ctx.fillStyle = LCD;
      ctx.fillRect(world.x + 3, y + 3, Math.max(0, world.w - 6), Math.max(0, HEIGHT - 9));
    }

    // Perfect shockwave & banner
    if (world.flash > 0) {
      const py = h - 36 - (world.pulseY - camera);
      const expand = (0.45 - world.flash) * 48;
      const top = world.blocks[world.blocks.length - 1];
      if (top) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.strokeRect(top.x - expand, py - expand * 0.25, top.w + expand * 2, HEIGHT - 3 + expand * 0.5);
      }
      ctx.fillStyle = INK;
      ctx.font = "700 20px Galmuri11, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(world.banner, w / 2, h * 0.26);
    }

    ctx.fillStyle = INK;
    ctx.font = "700 28px Galmuri11, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(world.score), w / 2, 46);
  });

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="쌓기. 겹칠 때 탭하세요" />
      {!ui.started && !ui.dead ? <Hint>막대가 겹칠 때 탭 · 3연속 완벽 시 너비 회복</Hint> : null}
      {ui.dead ? (
        <ResultCard
          title="탑이 무너졌어요"
          detail={`${ui.score}점${ui.maxCombo > 1 ? ` · 최대 완벽 ×${ui.maxCombo}` : ""}`}
          onRestart={onRestart}
        />
      ) : null}
    </div>
  );
}
