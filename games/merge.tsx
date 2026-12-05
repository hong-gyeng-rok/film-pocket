"use client";

import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import { useLatest } from "@/lib/use-latest";
import { fxMergeTone, fx } from "@/lib/feedback";
import {
  addBody,
  createWorld,
  findMergePair,
  resizeWorld,
  stepPhysics,
  wake,
  type PhysicsWorld,
} from "@/lib/merge-physics";
import { INK, LCD, MID, SOFT, blitFit, pixelSquare } from "@/lib/dmg";
import { MERGE } from "@/lib/glyphs";
import { PixelIcon } from "@/components/pixel-icon";
import { clamp } from "@/lib/rng";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";
import { PlayControlSlot } from "@/components/play-controls";
import { useGameCanvas } from "@/lib/use-game-canvas";

const TIERS = [
  { name: "쌀", r: 15 },
  { name: "누룩", r: 20 },
  { name: "매실", r: 26 },
  { name: "유자", r: 33 },
  { name: "대추", r: 41 },
  { name: "생강", r: 50 },
  { name: "솔잎", r: 60 },
  { name: "약초", r: 72 },
  { name: "막걸리", r: 86 },
  { name: "약주", r: 100 },
  { name: "술독", r: 116 },
] as const;

type Hud = {
  score: number;
  dead: boolean;
  next: string;
  hold: string;
  danger: number;
  shakes: number;
  removes: number;
  chart: boolean;
  merges: number;
  combo: number;
  maxTier: string;
  dropped: number;
};
type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string; r: number };
type Popup = { x: number; y: number; text: string; life: number; color: string };
type Run = {
  world: PhysicsWorld | null;
  next: number;
  hold: number;
  aim: number;
  cool: number;
  score: number;
  merges: number;
  dropped: number;
  combo: number;
  bestCombo: number;
  comboTime: number;
  maxTier: number;
  danger: number;
  dead: boolean;
  reported: boolean;
  acc: number;
  shake: number;
  removeLeft: number;
  shakeLeft: number;
  shakeSpent: number;
  removeSpent: number;
  sent: number;
  particles: Particle[];
  popups: Popup[];
  width: number;
  height: number;
};

let shadeTick = 0;

function radiusOf(level: number, scale: number) {
  return TIERS[level].r * scale;
}

function drawTier(ctx: CanvasRenderingContext2D, level: number, radius: number) {
  blitFit(ctx, MERGE[level] ?? MERGE[0], 0, 0, radius * 2);
}

export function MergeGame({ paused, onScore, onRestart }: GameProps) {
  const best = useSave().scores.merge ?? 0;
  const scoreRef = useLatest(onScore);
  const bestRef = useLatest(best);
  const runRef = useRef<Run | null>(null);
  const command = useRef<"shake" | "remove" | null>(null);
  const [ui, setUi] = useState<Hud>({
    score: 0,
    dead: false,
    next: TIERS[0].name,
    hold: TIERS[1].name,
    danger: 0,
    shakes: 0,
    removes: 0,
    chart: false,
    merges: 0,
    combo: 0,
    maxTier: TIERS[0].name,
    dropped: 0,
  });

  const canvasRef = useGameCanvas(paused || ui.chart, ({ ctx, w, h, dt, running, input }) => {
    let run = runRef.current;
    if (!run || !run.world) {
      run = {
        world: createWorld(w, h),
        next: 0,
        hold: 1 + Math.floor(Math.random() * 3),
        aim: w / 2,
        cool: 0,
        score: 0,
        merges: 0,
        dropped: 0,
        combo: 0,
        bestCombo: 0,
        comboTime: 0,
        maxTier: 0,
        danger: 0,
        dead: false,
        reported: false,
        acc: 0,
        shake: 0,
        removeLeft: 0,
        shakeLeft: 0,
        shakeSpent: 0,
        removeSpent: 0,
        sent: -1,
        particles: [],
        popups: [],
        width: w,
        height: h,
      };
      runRef.current = run;
    }
    const world = run.world;
    if (!world) return;
    if (run.width !== w || run.height !== h) {
      resizeWorld(world, w, h);
      run.width = w;
      run.height = h;
    }
    const scale = clamp(Math.min(w, h) / 430, 0.72, 1.15);
    const line = 126;

    if (running && !run.dead) {
      if (input.down || input.pressed) run.aim = input.x;
      run.aim = clamp(run.aim, 28, w - 28);
      if (input.released && run.cool <= 0) dropTier(run, scale);
      if (command.current === "shake") {
        command.current = null;
        doShake(run);
      } else if (command.current === "remove") {
        command.current = null;
        doRemove(run);
      }
      run.cool = Math.max(0, run.cool - dt);
      run.comboTime = Math.max(0, run.comboTime - dt);
      if (run.comboTime === 0) run.combo = 0;
      run.acc += dt;
      let guard = 0;
      while (run.acc >= 1 / 120 && guard < 5) {
        stepPhysics(world, 1 / 120);
        resolveMerges(run, scale);
        run.acc -= 1 / 120;
        guard += 1;
      }
      let threatening = false;
      for (const body of world.bodies) {
        if (body.dead) continue;
        const speed = Math.hypot(body.vx, body.vy);
        if (body.age > 1 && body.y < line && (body.asleep || speed < 28)) threatening = true;
      }
      run.danger = threatening ? run.danger + dt : Math.max(0, run.danger - dt * 1.4);
      if (run.danger >= 3) run.dead = true;
      stepBits(run, dt);
      const shakes = Math.floor(run.score / 450) - run.shakeSpent;
      const removes = Math.floor(run.score / 800) - run.removeSpent;
      const powersChanged = shakes !== run.shakeLeft || removes !== run.removeLeft;
      run.shakeLeft = shakes;
      run.removeLeft = removes;
      if (run.score !== run.sent) {
        run.sent = run.score;
        scoreRef.current(run.score);
        publish(run, setUi);
      } else if (powersChanged || Math.ceil(run.danger * 2) !== Math.ceil((run.danger - dt) * 2)) {
        publish(run, setUi);
      }
      if (run.dead && !run.reported) {
        run.reported = true;
        fx("fail");
        publish(run, setUi);
      }
    } else {
      stepBits(run, 0);
    }

    ctx.save();
    if (run.shake > 0) ctx.translate((Math.random() - 0.5) * 6, 0);
    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, w, h);
    shadeTick += dt;
    const blink = Math.floor(shadeTick * 6) % 2 === 0;
    ctx.strokeStyle = run.danger > 0.2 && blink ? INK : MID;
    ctx.lineWidth = run.danger > 0 ? 3 : 1.5;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(16, line);
    ctx.lineTo(w - 16, line);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(10, 70);
    ctx.lineTo(10, h - 8);
    ctx.lineTo(w - 10, h - 8);
    ctx.lineTo(w - 10, 70);
    ctx.stroke();
    ctx.strokeStyle = SOFT;
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 8]);
    ctx.beginPath();
    ctx.moveTo(run.aim, 18);
    ctx.lineTo(run.aim, h - 20);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const body of world.bodies) {
      if (body.dead) continue;
      ctx.save();
      ctx.translate(body.x, body.y);
      const squash = body.squash;
      ctx.scale(1 + squash, 1 - squash * 0.7);
      drawTier(ctx, body.level, body.r);
      ctx.restore();
    }
    for (const bit of run.particles) {
      ctx.globalAlpha = Math.max(0, bit.life);
      pixelSquare(ctx, bit.x, bit.y, bit.r * 2, bit.color);
    }
    ctx.globalAlpha = 1;
    for (const popup of run.popups) {
      ctx.globalAlpha = Math.max(0, popup.life);
      ctx.fillStyle = popup.color;
      ctx.font = "700 18px Galmuri11, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(popup.text, popup.x, popup.y);
    }
    ctx.globalAlpha = 1;
    if (run.cool <= 0 && !run.dead) {
      const previewR = radiusOf(run.next, scale);
      ctx.globalAlpha = 0.92;
      ctx.save();
      ctx.translate(clamp(run.aim, previewR + 18, w - previewR - 18), previewR + 8);
      drawTier(ctx, run.next, previewR);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = INK;
    ctx.font = "700 26px Galmuri11, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(String(run.score), 18, 36);
    ctx.fillStyle = MID;
    ctx.font = "700 13px Galmuri11, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`최고 ${Math.floor(bestRef.current)}`, w - 16, 28);
    ctx.fillText(`다음 ${TIERS[run.hold].name}`, w - 16, 48);
    if (run.danger > 0.2) {
      ctx.fillStyle = blink ? INK : LCD;
      ctx.font = "700 22px Galmuri11, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`넘침 ${(3 - run.danger).toFixed(1)}`, w / 2, line - 12);
    }
    if (run.combo > 1) {
      ctx.fillStyle = INK;
      ctx.font = "700 16px Galmuri11, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`콤보 x${run.combo}`, w / 2, 78);
    }
    ctx.restore();
  });

  return (
    <div className="play-frame">
      <div className="play-board" data-play>
        <canvas ref={canvasRef} className="game-canvas" role="application" aria-label="과일합체. 끌어 조준하고 손을 떼면 떨어집니다" />
        {ui.chart ? (
          <div
            className="play-chart"
            role="dialog"
            aria-label="재료 진화 도감"
            onClick={() => setUi((current) => ({ ...current, chart: false }))}
          >
            <div className="panel w-full max-w-[340px] max-h-full overflow-auto p-3" onClick={(event) => event.stopPropagation()}>
              <h2 className="text-lg font-black">재료 진화</h2>
              <p className="mt-0.5 text-xs text-dim">같은 재료가 만나면 다음 단계가 됩니다. 마지막은 술독.</p>
              <ol className="mt-2.5 grid grid-cols-2 gap-1.5">
                {TIERS.map((tier, index) => (
                  <li key={tier.name} className="flex items-center gap-2 border-2 border-accent bg-panel p-1">
                    <span className="grid h-8 w-8 shrink-0 place-items-center bg-film">
                      <PixelIcon rows={MERGE[index]} scale={1} />
                    </span>
                    <span className="truncate text-xs font-bold">
                      {index + 1}. {tier.name}
                    </span>
                  </li>
                ))}
              </ol>
              <button type="button" className="film-btn mt-3 w-full" onClick={() => setUi((current) => ({ ...current, chart: false }))}>
                닫기
              </button>
            </div>
          </div>
        ) : null}
      </div>
      <PlayControlSlot>
        <div className="grid grid-cols-3 gap-2">
          <button type="button" className="film-btn ghost" onClick={() => setUi((current) => ({ ...current, chart: !current.chart }))}>
            {ui.chart ? "닫기" : "도감"}
          </button>
          <button type="button" className="film-btn" disabled={ui.shakes <= 0 || ui.dead} onClick={() => { command.current = "shake"; }}>
            흔들기 {ui.shakes}
          </button>
          <button type="button" className="film-btn" disabled={ui.removes <= 0 || ui.dead} onClick={() => { command.current = "remove"; }}>
            작은 것 {ui.removes}
          </button>
        </div>
      </PlayControlSlot>
      {ui.dead ? (
        <div className="result-scrim">
          <div className="result-card">
            <h2 className="text-2xl font-black">독이 넘쳤어요</h2>
            <p className="mt-2 text-sm text-dim">
              {ui.score}점 · 최고 {Math.max(ui.score, Math.floor(best))} · 합체 {ui.merges}회
            </p>
            <p className="text-sm text-dim">
              최고 단계 {ui.maxTier} · 콤보 {ui.combo} · 떨어뜨린 재료 {ui.dropped}
            </p>
            <button type="button" className="film-btn mt-5 w-full" onClick={onRestart}>
              다시
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function publish(run: Run, setUi: Dispatch<SetStateAction<Hud>>) {
  setUi((current) => ({
    ...current,
    score: run.score,
    dead: run.dead,
    next: TIERS[run.next].name,
    hold: TIERS[run.hold].name,
    danger: run.danger,
    shakes: Math.max(0, run.shakeLeft),
    removes: Math.max(0, run.removeLeft),
    merges: run.merges,
    combo: run.bestCombo,
    maxTier: TIERS[run.maxTier].name,
    dropped: run.dropped,
  }));
}

function dropTier(run: Run, scale: number) {
  const world = run.world;
  if (!world) return;
  const radius = radiusOf(run.next, scale);
  const x = clamp(run.aim, world.left + radius, world.right - radius);
  const y = radius + 6;
  for (const body of world.bodies) {
    if (body.dead) continue;
    const dx = body.x - x;
    const dy = body.y - y;
    if (dx * dx + dy * dy < (body.r + radius) * (body.r + radius)) return;
  }
  addBody(world, { x, y, r: radius, vy: 80, level: run.next });
  run.dropped += 1;
  run.next = run.hold;
  run.hold = Math.floor(Math.random() * 5);
  run.cool = 0.42;
  fx("tap");
}

function resolveMerges(run: Run, scale: number) {
  const world = run.world;
  if (!world) return;
  const pair = findMergePair(world.bodies, TIERS.length - 1);
  if (!pair) return;
  const a = world.bodies[pair.i];
  const b = world.bodies[pair.j];
  const level = a.level + 1;
  const radius = radiusOf(level, scale);
  const x = clamp((a.x + b.x) / 2, world.left + radius, world.right - radius);
  const y = clamp((a.y + b.y) / 2, radius, world.floor - radius);
  a.dead = true;
  b.dead = true;
  const born = addBody(world, {
    x,
    y,
    r: radius,
    vx: (a.vx + b.vx) * 0.25,
    vy: Math.min(-30, (a.vy + b.vy) * 0.25),
    level,
  });
  born.squash = 0.48;
  born.age = 0.2;
  wake(born);
  run.combo = run.comboTime > 0 ? run.combo + 1 : 1;
  run.comboTime = 1.15;
  run.bestCombo = Math.max(run.bestCombo, run.combo);
  run.merges += 1;
  run.maxTier = Math.max(run.maxTier, level);
  const gained = (level + 1) * 2 * run.combo;
  run.score += gained;
  burst(run, x, y, level % 2 === 0 ? INK : MID);
  run.popups.push({ x, y: y - radius, text: run.combo > 1 ? `+${gained} x${run.combo}` : `+${gained}`, life: 1, color: INK });
  fxMergeTone(level + run.combo);
}

function doShake(run: Run) {
  const earned = Math.floor(run.score / 450) - run.shakeSpent;
  if (earned <= 0 || !run.world) return;
  run.shakeSpent += 1;
  run.shake = 0.25;
  for (const body of run.world.bodies) {
    if (body.dead) continue;
    wake(body);
    body.vx += (Math.random() - 0.5) * 280;
    body.vy -= Math.random() * 180;
  }
  fx("hit");
}

function doRemove(run: Run) {
  const earned = Math.floor(run.score / 800) - run.removeSpent;
  if (earned <= 0 || !run.world) return;
  const candidates = run.world.bodies.filter((body) => !body.dead);
  if (!candidates.length) return;
  candidates.sort((a, b) => a.level - b.level || a.r - b.r);
  const target = candidates[0];
  target.dead = true;
  run.removeSpent += 1;
  burst(run, target.x, target.y, target.level % 2 === 0 ? INK : MID);
  fx("score");
}

function burst(run: Run, x: number, y: number, color: string) {
  for (let i = 0; i < 10; i += 1) {
    const angle = (Math.PI * 2 * i) / 10;
    run.particles.push({
      x,
      y,
      vx: Math.cos(angle) * (70 + Math.random() * 80),
      vy: Math.sin(angle) * (70 + Math.random() * 80),
      life: 0.7,
      color,
      r: 3 + Math.random() * 3,
    });
  }
}

function stepBits(run: Run, dt: number) {
  if (run.shake > 0 && dt > 0) run.shake -= dt;
  for (const bit of run.particles) {
    bit.life -= dt;
    bit.x += bit.vx * dt;
    bit.y += bit.vy * dt;
    bit.vy += 200 * dt;
  }
  run.particles = run.particles.filter((bit) => bit.life > 0);
  for (const popup of run.popups) {
    popup.life -= dt;
    popup.y -= 28 * dt;
  }
  run.popups = run.popups.filter((popup) => popup.life > 0);
}
