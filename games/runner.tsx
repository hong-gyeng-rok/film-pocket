"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { INK, LCD, MID, SOFT, blitFit, pixelDisc, pixelSquare } from "@/lib/dmg";
import { ACTORS } from "@/lib/glyphs";
import { runnerFrame, stepJump } from "@/lib/runner-layout";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type Obs = { lane: number; y: number; kind: "block" | "hurdle" | "coin"; taken?: boolean };
type Spark = { x: number; y: number; vx: number; vy: number; life: number };
type Pop = { x: number; y: number; text: string; life: number };
type World = {
  lane: number;
  x: number;
  jump: number;
  vy: number;
  obs: Obs[];
  sparks: Spark[];
  pops: Pop[];
  spawn: number;
  dist: number;
  bonus: number;
  coins: number;
  age: number;
  score: number;
  shake: number;
  dead: boolean;
  reported: boolean;
  started: boolean;
};

export function RunnerGame({ paused, onScore, onRestart }: GameProps) {
  const worldRef = useRef<World | null>(null);
  const scoreRef = useLatest(onScore);
  const [ui, setUi] = useState({ score: 0, coins: 0, dead: false, started: false });

  const canvasRef = useGameCanvas(paused, ({ ctx, w, h, dt, running, input }) => {
    let world = worldRef.current;
    if (!world) {
      world = {
        lane: 1,
        x: 1,
        jump: 0,
        vy: 0,
        obs: [],
        sparks: [],
        pops: [],
        spawn: 0.4,
        dist: 0,
        bonus: 0,
        coins: 0,
        age: 0,
        score: 0,
        shake: 0,
        dead: false,
        reported: false,
        started: false,
      };
      worldRef.current = world;
    }

    if (running) {
      for (const s of world.sparks) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
      }
      world.sparks = world.sparks.filter((s) => s.life > 0);
      for (const p of world.pops) {
        p.y -= 36 * dt;
        p.life -= dt;
      }
      world.pops = world.pops.filter((p) => p.life > 0);
      if (world.shake > 0) world.shake = Math.max(0, world.shake - dt);

      if (!world.dead) {
        world.age += dt;
        const armed = world.age > 0.2;
        if (armed && (input.swipe === "left" || input.key === "ArrowLeft")) {
          if (world.lane > 0) fx("tap");
          world.lane = Math.max(0, world.lane - 1);
          world.started = true;
        }
        if (armed && (input.swipe === "right" || input.key === "ArrowRight")) {
          if (world.lane < 2) fx("tap");
          world.lane = Math.min(2, world.lane + 1);
          world.started = true;
        }
        const takeoff = armed && (input.swipe === "up" || input.key === "ArrowUp" || input.key === " ") && world.jump <= 0;
        if (takeoff) {
          world.started = true;
          fx("tap");
        }
        // Fast slam down from mid-air
        if (armed && world.jump > 0 && (input.swipe === "down" || input.key === "ArrowDown")) {
          world.vy = Math.min(world.vy, -760);
        }
        if (armed && !world.started && (input.pressed || input.swipe)) world.started = true;

        if (world.started) {
          const step = stepJump(world.jump, world.vy, dt, takeoff);
          world.jump = step.jump;
          world.vy = step.vy;
          world.x += (world.lane - world.x) * Math.min(1, dt * 14);
          const speed = Math.min(540, 260 + world.score * 2.8);
          world.dist += speed * dt;
          const nextScore = Math.floor(world.dist / 48) + world.bonus;
          if (nextScore !== world.score) {
            world.score = nextScore;
            scoreRef.current(world.score);
            setUi({ score: world.score, coins: world.coins, dead: false, started: true });
          }
          world.spawn -= dt;
          if (world.spawn <= 0) {
            world.spawn = Math.max(0.38, 0.92 - world.score * 0.005);
            const lane = Math.floor(Math.random() * 3);
            const kind: Obs["kind"] = Math.random() < 0.38 ? "hurdle" : "block";
            world.obs.push({ lane, y: -40, kind });
            // Place a collectible coin either in an open lane or over a hurdle
            if (Math.random() < 0.55) {
              const coinLane = kind === "hurdle" && Math.random() < 0.5 ? lane : (lane + 1 + Math.floor(Math.random() * 2)) % 3;
              world.obs.push({ lane: coinLane, y: -40, kind: "coin" });
            }
          }
          for (const obs of world.obs) obs.y += speed * dt;
          const frame = runnerFrame(w, h, world.x, world.jump);
          const py = frame.foot;
          const playerLane = Math.round(world.x);
          for (const obs of world.obs) {
            if (obs.taken || obs.lane !== playerLane) continue;
            if (obs.kind === "coin") {
              if (obs.y > py - 32 && obs.y < py + 32) {
                obs.taken = true;
                world.bonus += 5;
                world.coins += 1;
                world.score = Math.floor(world.dist / 48) + world.bonus;
                scoreRef.current(world.score);
                fx("score");
                world.pops.push({ x: frame.center, y: frame.top - 8, text: "+5", life: 0.6 });
                for (let i = 0; i < 6; i += 1) {
                  const ang = (Math.PI * 2 * i) / 6;
                  world.sparks.push({ x: frame.center, y: frame.top + 12, vx: Math.cos(ang) * 75, vy: Math.sin(ang) * 75, life: 0.28 });
                }
                setUi({ score: world.score, coins: world.coins, dead: false, started: true });
              }
              continue;
            }
            if (obs.y > py - 20 && obs.y < py + 36) {
              if (obs.kind === "hurdle" && world.jump > 26) continue;
              world.dead = true;
              world.shake = 0.2;
              for (let i = 0; i < 10; i += 1) {
                const ang = Math.random() * Math.PI * 2;
                world.sparks.push({ x: frame.center, y: frame.top + 16, vx: Math.cos(ang) * 120, vy: Math.sin(ang) * 120, life: 0.36 });
              }
            }
          }
          world.obs = world.obs.filter((obs) => !obs.taken && obs.y < h + 40);
        }
        if (world.dead && !world.reported) {
          world.reported = true;
          fx("fail");
          setUi({ score: world.score, coins: world.coins, dead: true, started: true });
        }
      }
    }

    ctx.save();
    if (world.shake > 0) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);
    const frame = runnerFrame(w, h, world.x, world.jump);

    // Lanes + scrolling speed dashes
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i === 1 ? SOFT : LCD;
      ctx.fillRect(frame.laneLeft(i), 0, frame.laneW, h);
    }
    ctx.fillStyle = MID;
    const dashStep = 56;
    const dashOff = world.dist % dashStep;
    for (let i = 1; i <= 2; i += 1) {
      const lx = frame.laneLeft(i) - 1;
      for (let y = -dashStep; y < h + dashStep; y += dashStep) {
        ctx.fillRect(lx, y + dashOff, 2, 24);
      }
    }

    // Obstacles and coins
    for (const obs of world.obs) {
      const x = frame.laneLeft(obs.lane) + 6;
      const laneW = Math.max(12, frame.laneW - 12);
      if (obs.kind === "coin") {
        const cx = frame.laneLeft(obs.lane) + frame.laneW / 2;
        pixelDisc(ctx, cx, obs.y + 10, 9, INK);
        pixelDisc(ctx, cx, obs.y + 10, 5, LCD);
        pixelSquare(ctx, cx, obs.y + 10, 3, MID);
      } else if (obs.kind === "hurdle") {
        ctx.fillStyle = MID;
        ctx.fillRect(x, obs.y, laneW, 18);
        ctx.fillStyle = INK;
        ctx.fillRect(x, obs.y, laneW, 4);
        ctx.fillStyle = LCD;
        for (let sx = x + 6; sx < x + laneW - 6; sx += 12) {
          ctx.fillRect(sx, obs.y + 7, 5, 5);
        }
      } else {
        ctx.fillStyle = INK;
        ctx.fillRect(x, obs.y, laneW, 40);
        ctx.fillStyle = MID;
        ctx.fillRect(x + 4, obs.y + 4, Math.max(4, laneW - 8), 8);
      }
    }

    // Ground shadow when jumping
    const shadowScale = Math.max(0.45, 1 - world.jump / 140);
    const sw = frame.bodyW * shadowScale;
    ctx.fillStyle = MID;
    ctx.fillRect(frame.center - sw / 2, frame.foot - 6, sw, 6);

    // Runner body
    ctx.fillStyle = INK;
    ctx.fillRect(frame.left, frame.top, frame.bodyW, frame.bodyH);
    blitFit(ctx, ACTORS.face, frame.center, frame.top + 12, Math.min(22, frame.bodyW));

    for (const s of world.sparks) {
      pixelSquare(ctx, s.x, s.y, 4, INK);
    }
    ctx.fillStyle = INK;
    ctx.font = "700 14px Galmuri11, sans-serif";
    ctx.textAlign = "center";
    for (const p of world.pops) {
      ctx.fillText(p.text, p.x, p.y);
    }

    ctx.fillStyle = INK;
    ctx.font = "700 28px Galmuri11, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(world.score), w / 2, 46);
    ctx.restore();
  });

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="세 갈래. 좌우로 피하고 위로 점프하세요" />
      {!ui.started && !ui.dead ? <Hint>좌우 이동 · 위 점프 · 아래 급강하</Hint> : null}
      {ui.dead ? (
        <ResultCard
          title="부딪혔어요"
          detail={`${ui.score}점${ui.coins > 0 ? ` · 토큰 ${ui.coins}개` : ""}`}
          onRestart={onRestart}
        />
      ) : null}
    </div>
  );
}
