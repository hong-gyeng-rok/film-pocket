"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { INK, LCD, MID } from "@/lib/dmg";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type Block = { x: number; y: number; w: number };
type World = {
  blocks: Block[];
  x: number;
  w: number;
  dir: number;
  y: number;
  speed: number;
  score: number;
  dead: boolean;
  reported: boolean;
  started: boolean;
  flash: number;
  banner: string;
};

const HEIGHT = 26;

export function StackGame({ paused, onScore, onRestart }: GameProps) {
  const worldRef = useRef<World | null>(null);
  const scoreRef = useLatest(onScore);
  const [ui, setUi] = useState({ score: 0, dead: false, started: false });

  const canvasRef = useGameCanvas(paused, ({ ctx, w, h, dt, running, input }) => {
    let world = worldRef.current;
    if (!world) {
      const baseW = Math.min(168, w * 0.46);
      world = {
        blocks: [{ x: (w - baseW) / 2, y: 0, w: baseW }],
        x: (w - baseW) / 2,
        w: baseW,
        dir: 1,
        y: HEIGHT,
        speed: 160,
        score: 0,
        dead: false,
        reported: false,
        started: false,
        flash: 0,
        banner: "",
      };
      worldRef.current = world;
    }

    if (running && !world.dead) {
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
          world.banner = "완벽";
          world.flash = 0.35;
          fx("score");
        } else if (overlap <= 2) {
          world.dead = true;
        } else {
          world.x = left;
          world.w = overlap;
          fx("tap");
        }
        if (!world.dead) {
          world.blocks.push({ x: world.x, y: world.y, w: world.w });
          world.score += 1;
          scoreRef.current(world.score);
          world.y += HEIGHT;
          world.speed = Math.min(420, 160 + world.score * 14);
          setUi({ score: world.score, dead: false, started: true });
        }
      }
      if (world.flash > 0) world.flash -= dt;
      if (world.dead && !world.reported) {
        world.reported = true;
        fx("fail");
        setUi({ score: world.score, dead: true, started: true });
      }
    }

    const camera = Math.max(0, world.y - h * 0.62);
    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);
    world.blocks.forEach((block, index) => {
      const y = h - 36 - (block.y - camera);
      ctx.fillStyle = index % 2 === 0 ? INK : MID;
      ctx.fillRect(block.x, y, block.w, HEIGHT - 3);
    });
    if (!world.dead) {
      const y = h - 36 - (world.y - camera);
      ctx.fillStyle = INK;
      ctx.fillRect(world.x, y, world.w, HEIGHT - 3);
      ctx.fillStyle = LCD;
      ctx.fillRect(world.x + 3, y + 3, Math.max(0, world.w - 6), Math.max(0, HEIGHT - 9));
    }
    if (world.flash > 0) {
      ctx.fillStyle = INK;
      ctx.font = "700 22px Galmuri11, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(world.banner, w / 2, h * 0.28);
    }
    ctx.fillStyle = INK;
    ctx.font = "700 28px Galmuri11, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(world.score), w / 2, 46);
  });

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="쌓기. 겹칠 때 탭하세요" />
      {!ui.started && !ui.dead ? <Hint>막대가 겹칠 때 탭</Hint> : null}
      {ui.dead ? <ResultCard title="탑이 무너졌어요" detail={`${ui.score}층을 쌓았어요`} onRestart={onRestart} /> : null}
    </div>
  );
}
