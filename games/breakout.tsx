"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { clamp } from "@/lib/rng";
import { INK, LCD, MID, SOFT, pixelDisc, pixelSquare } from "@/lib/dmg";
import type { GameProps } from "@/lib/types";
import { useGameCanvas } from "@/lib/use-game-canvas";

type Brick = { x: number; y: number; w: number; h: number; hp: number; maxHp: number; shade: number };
type Ball = { x: number; y: number; vx: number; vy: number; trail: { x: number; y: number }[] };
type PowerUp = { x: number; y: number; vy: number; kind: "wide" | "multi" | "life" };
type Spark = { x: number; y: number; vx: number; vy: number; life: number };
type Pop = { x: number; y: number; text: string; life: number };

type World = {
  bricks: Brick[];
  balls: Ball[];
  powers: PowerUp[];
  sparks: Spark[];
  pops: Pop[];
  stuck: boolean;
  paddle: number;
  wideTimer: number;
  stage: number;
  combo: number;
  score: number;
  lives: number;
  dead: boolean;
  reported: boolean;
  started: boolean;
  shake: number;
  banner: string;
  bannerT: number;
};

function buildStage(w: number, stage: number): Brick[] {
  const bricks: Brick[] = [];
  const cols = 7;
  const rows = Math.min(7, 5 + Math.floor((stage - 1) / 2));
  const bw = (w - 24) / cols;
  const pattern = (stage - 1) % 4;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (pattern === 1 && (row + col) % 2 === 1 && row > 0 && row < rows - 1) continue;
      if (pattern === 2 && row === 2 && (col === 2 || col === 3 || col === 4)) continue;
      if (pattern === 3 && Math.abs(col - 3) + Math.abs(row - Math.floor(rows / 2)) > 4) continue;
      const tough = row === 0 || (stage >= 2 && row === 1 && col % 2 === 0);
      const hp = tough ? 2 : 1;
      bricks.push({
        x: 12 + col * bw,
        y: 58 + row * 22,
        w: bw - 4,
        h: 18,
        hp,
        maxHp: hp,
        shade: row % 3,
      });
    }
  }
  return bricks;
}

function circleRect(cx: number, cy: number, r: number, brick: Brick) {
  const x = clamp(cx, brick.x, brick.x + brick.w);
  const y = clamp(cy, brick.y, brick.y + brick.h);
  return (cx - x) ** 2 + (cy - y) ** 2 <= r * r;
}

export function BreakoutGame({ paused, onScore, onRestart }: GameProps) {
  const worldRef = useRef<World | null>(null);
  const scoreRef = useLatest(onScore);
  const [ui, setUi] = useState({ score: 0, stage: 1, dead: false, started: false });

  const canvasRef = useGameCanvas(paused, ({ ctx, w, h, dt, running, input }) => {
    let world = worldRef.current;
    if (!world) {
      world = {
        bricks: buildStage(w, 1),
        balls: [{ x: w / 2, y: h - 56, vx: 155, vy: -295, trail: [] }],
        powers: [],
        sparks: [],
        pops: [],
        stuck: true,
        paddle: w / 2,
        wideTimer: 0,
        stage: 1,
        combo: 0,
        score: 0,
        lives: 3,
        dead: false,
        reported: false,
        started: false,
        shake: 0,
        banner: "",
        bannerT: 0,
      };
      worldRef.current = world;
    }

    const basePaddleW = Math.max(72, w * 0.22);
    const paddleW = world.wideTimer > 0 ? Math.min(w * 0.36, basePaddleW * 1.45) : basePaddleW;
    const py = h - 40;

    if (running) {
      for (const s of world.sparks) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 260 * dt;
        s.life -= dt;
      }
      world.sparks = world.sparks.filter((s) => s.life > 0);
      for (const p of world.pops) {
        p.y -= 36 * dt;
        p.life -= dt;
      }
      world.pops = world.pops.filter((p) => p.life > 0);
      if (world.shake > 0) world.shake = Math.max(0, world.shake - dt);
      if (world.bannerT > 0) world.bannerT = Math.max(0, world.bannerT - dt);
      if (world.wideTimer > 0) world.wideTimer = Math.max(0, world.wideTimer - dt);

      if (!world.dead) {
        if (input.down || input.keys.has("ArrowLeft") || input.keys.has("ArrowRight")) {
          if (!world.started) {
            world.started = true;
            setUi({ score: world.score, stage: world.stage, dead: false, started: true });
          }
        }
        if (input.down) world.paddle = clamp(input.x, paddleW / 2, w - paddleW / 2);
        if (input.keys.has("ArrowLeft")) world.paddle = clamp(world.paddle - 380 * dt, paddleW / 2, w - paddleW / 2);
        if (input.keys.has("ArrowRight")) world.paddle = clamp(world.paddle + 380 * dt, paddleW / 2, w - paddleW / 2);

        if (world.stuck) {
          const main = world.balls[0];
          if (main) {
            main.x = world.paddle;
            main.y = py - 14;
            main.trail = [];
          }
          if (input.released || input.key === " ") {
            world.stuck = false;
            world.started = true;
            const spd = Math.min(390, 300 + (world.stage - 1) * 22);
            if (main) {
              main.vx = (Math.random() < 0.5 ? -1 : 1) * (spd * 0.48);
              main.vy = -spd;
            }
            fx("tap");
          }
        } else {
          // Update power-ups
          for (const p of world.powers) {
            p.y += p.vy * dt;
            if (p.y > py - 10 && p.y < py + 18 && Math.abs(p.x - world.paddle) < paddleW / 2 + 12) {
              p.y = h + 100;
              if (p.kind === "wide") {
                world.wideTimer = 10;
                world.pops.push({ x: world.paddle, y: py - 18, text: "패들 확장!", life: 0.9 });
                fx("score");
              } else if (p.kind === "life") {
                world.lives = Math.min(4, world.lives + 1);
                world.pops.push({ x: world.paddle, y: py - 18, text: "목숨 +1", life: 0.9 });
                fx("win");
              } else if (p.kind === "multi") {
                const src = world.balls[0];
                if (src && world.balls.length < 6) {
                  world.balls.push(
                    { x: src.x, y: src.y, vx: src.vx + 110, vy: -Math.abs(src.vy), trail: [] },
                    { x: src.x, y: src.y, vx: src.vx - 110, vy: -Math.abs(src.vy), trail: [] },
                  );
                }
                world.pops.push({ x: world.paddle, y: py - 18, text: "멀티볼!", life: 0.9 });
                fx("win");
              }
            }
          }
          world.powers = world.powers.filter((p) => p.y < h + 24);

          // Update balls
          for (const ball of world.balls) {
            ball.trail.push({ x: ball.x, y: ball.y });
            if (ball.trail.length > 5) ball.trail.shift();
            ball.x += ball.vx * dt;
            ball.y += ball.vy * dt;
            if (ball.x < 8) {
              ball.x = 8;
              ball.vx = Math.abs(ball.vx);
            }
            if (ball.x > w - 8) {
              ball.x = w - 8;
              ball.vx = -Math.abs(ball.vx);
            }
            if (ball.y < 44) {
              ball.y = 44;
              ball.vy = Math.abs(ball.vy);
            }
            if (ball.vy > 0 && ball.y > py - 10 && ball.y < py + 12 && Math.abs(ball.x - world.paddle) < paddleW / 2 + 8) {
              ball.y = py - 10;
              const hit = clamp((ball.x - world.paddle) / (paddleW / 2), -1, 1);
              const speed = Math.hypot(ball.vx, ball.vy);
              ball.vx = hit * speed * 0.85;
              ball.vy = -Math.max(180, Math.sqrt(Math.max(10000, speed * speed - ball.vx * ball.vx)));
              world.combo = 0;
              fx("tap");
            }
            for (const brick of world.bricks) {
              if (brick.hp <= 0) continue;
              if (!circleRect(ball.x, ball.y, 7, brick)) continue;
              brick.hp -= 1;
              world.combo += 1;
              const bonus = brick.hp <= 0 ? 10 + Math.min(20, (world.combo - 1) * 2) : 5;
              world.score += bonus;
              scoreRef.current(world.score);
              world.shake = 0.06;
              const fromLeft = Math.abs(ball.x - brick.x);
              const fromRight = Math.abs(ball.x - (brick.x + brick.w));
              const fromTop = Math.abs(ball.y - brick.y);
              const fromBottom = Math.abs(ball.y - (brick.y + brick.h));
              const min = Math.min(fromLeft, fromRight, fromTop, fromBottom);
              if (min === fromLeft || min === fromRight) ball.vx *= -1;
              else ball.vy *= -1;

              const cx = brick.x + brick.w / 2;
              const cy = brick.y + brick.h / 2;
              if (brick.hp <= 0) {
                fx(world.combo >= 4 ? "score" : "hit");
                for (let i = 0; i < 6; i += 1) {
                  const ang = Math.random() * Math.PI * 2;
                  world.sparks.push({ x: cx, y: cy, vx: Math.cos(ang) * 95, vy: Math.sin(ang) * 95 - 30, life: 0.32 });
                }
                if (world.combo >= 3) {
                  world.pops.push({ x: cx, y: cy, text: `+${bonus}`, life: 0.55 });
                }
                if (Math.random() < 0.16 && world.powers.length < 3) {
                  const r = Math.random();
                  const kind: PowerUp["kind"] = r < 0.45 ? "wide" : r < 0.85 ? "multi" : "life";
                  world.powers.push({ x: cx, y: cy, vy: 118, kind });
                }
              } else {
                fx("tap");
              }
              setUi({ score: world.score, stage: world.stage, dead: false, started: true });
              break;
            }
          }

          world.balls = world.balls.filter((b) => b.y <= h + 16);
          if (world.balls.length === 0) {
            world.lives -= 1;
            world.combo = 0;
            world.wideTimer = 0;
            world.powers = [];
            fx("fail");
            if (world.lives <= 0) {
              world.dead = true;
            } else {
              world.stuck = true;
              world.balls = [{ x: world.paddle, y: py - 14, vx: 155, vy: -300, trail: [] }];
            }
          }

          // Advance stage when all bricks cleared
          if (!world.dead && world.bricks.every((brick) => brick.hp <= 0)) {
            world.stage += 1;
            world.score += 100;
            scoreRef.current(world.score);
            world.bricks = buildStage(w, world.stage);
            world.powers = [];
            world.stuck = true;
            world.balls = [{ x: world.paddle, y: py - 14, vx: 165, vy: -320, trail: [] }];
            world.banner = `스테이지 ${world.stage}! (+100)`;
            world.bannerT = 1.4;
            fx("win");
            setUi({ score: world.score, stage: world.stage, dead: false, started: true });
          }
        }

        if (world.dead && !world.reported) {
          world.reported = true;
          setUi({ score: world.score, stage: world.stage, dead: true, started: true });
        }
      }
    }

    ctx.save();
    if (world.shake > 0) ctx.translate((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3);
    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);

    // HUD divider
    ctx.fillStyle = MID;
    ctx.fillRect(0, 40, w, 2);

    // Bricks
    const colors = [INK, MID, SOFT];
    for (const brick of world.bricks) {
      if (brick.hp <= 0) continue;
      ctx.fillStyle = brick.hp >= 2 ? INK : colors[brick.shade];
      ctx.fillRect(brick.x, brick.y, brick.w, brick.h);
      if (brick.hp >= 2) {
        ctx.fillStyle = LCD;
        ctx.fillRect(brick.x + 3, brick.y + 3, brick.w - 6, brick.h - 6);
        ctx.fillStyle = MID;
        ctx.fillRect(brick.x + 5, brick.y + 5, brick.w - 10, brick.h - 10);
      } else if (brick.maxHp >= 2) {
        ctx.fillStyle = LCD;
        ctx.fillRect(brick.x + brick.w * 0.45, brick.y + 2, 2, brick.h - 4);
      }
    }

    // Power-up capsules
    for (const p of world.powers) {
      ctx.fillStyle = INK;
      ctx.fillRect(p.x - 12, p.y - 8, 24, 16);
      ctx.fillStyle = LCD;
      ctx.fillRect(p.x - 10, p.y - 6, 20, 12);
      ctx.fillStyle = INK;
      ctx.font = "700 11px Galmuri11, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(p.kind === "wide" ? "W" : p.kind === "multi" ? "M" : "+", p.x, p.y + 4);
    }

    // Paddle
    ctx.fillStyle = INK;
    ctx.fillRect(world.paddle - paddleW / 2, py, paddleW, 12);
    ctx.fillStyle = world.wideTimer > 0 ? LCD : SOFT;
    ctx.fillRect(world.paddle - paddleW / 2 + 4, py + 3, paddleW - 8, 4);

    // Balls + trail
    for (const ball of world.balls) {
      ball.trail.forEach((pt, idx) => {
        pixelSquare(ctx, pt.x, pt.y, 2 + idx, SOFT);
      });
      pixelDisc(ctx, ball.x, ball.y, 7, INK);
    }

    // Sparks & floating popups
    for (const s of world.sparks) {
      pixelSquare(ctx, s.x, s.y, 4, MID);
    }
    ctx.fillStyle = INK;
    ctx.font = "700 12px Galmuri11, sans-serif";
    ctx.textAlign = "center";
    for (const p of world.pops) {
      ctx.fillText(p.text, p.x, p.y);
    }

    if (world.bannerT > 0) {
      ctx.fillStyle = INK;
      ctx.font = "700 20px Galmuri11, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(world.banner, w / 2, h * 0.56);
    }

    // HUD
    ctx.fillStyle = INK;
    ctx.font = "700 16px Galmuri11, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`${world.score}`, 12, 28);
    ctx.textAlign = "center";
    ctx.fillText(`ST.${world.stage}`, w / 2, 28);
    ctx.textAlign = "right";
    ctx.fillText("♥".repeat(Math.max(0, world.lives)), w - 12, 28);
    ctx.restore();
  });

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="벽돌깨기. 패들을 드래그하세요" />
      {!ui.started && !ui.dead ? <Hint>드래그해 패들을 움직이고, 캡슐(W/M/+)을 받으세요</Hint> : null}
      {ui.dead ? (
        <ResultCard title="공을 놓쳤어요" detail={`${ui.score}점 · 스테이지 ${ui.stage}`} onRestart={onRestart} />
      ) : null}
    </div>
  );
}
