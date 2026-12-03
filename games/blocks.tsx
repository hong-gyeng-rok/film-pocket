"use client";

import { useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { INK, MID, SOFT } from "@/lib/dmg";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import type { GameProps } from "@/lib/types";

type Shape = [number, number][];

const SHAPES: Shape[] = [
  [[0, 0]],
  [[0, 0], [0, 1]],
  [[0, 0], [1, 0]],
  [[0, 0], [0, 1], [0, 2]],
  [[0, 0], [1, 0], [2, 0]],
  [[0, 0], [0, 1], [0, 2], [0, 3]],
  [[0, 0], [0, 1], [1, 0], [1, 1]],
  [[0, 0], [0, 1], [0, 2], [1, 2]],
  [[0, 0], [1, 0], [2, 0], [2, 1]],
  [[0, 1], [1, 0], [1, 1], [1, 2]],
  [[0, 0], [0, 1], [1, 1], [1, 2]],
  [[0, 1], [0, 2], [1, 0], [1, 1]],
  [[0, 0], [0, 1], [0, 2], [1, 1]],
  [[0, 0], [1, 0], [1, 1]],
];

function randomShape() {
  return SHAPES[Math.floor(Math.random() * SHAPES.length)];
}

function fits(grid: number[][], shape: Shape, r: number, c: number) {
  return shape.every(([dr, dc]) => {
    const rr = r + dr;
    const cc = c + dc;
    return rr >= 0 && cc >= 0 && rr < 8 && cc < 8 && grid[rr][cc] === 0;
  });
}

function anyFit(grid: number[][], shape: Shape) {
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) if (fits(grid, shape, r, c)) return true;
  }
  return false;
}

export function BlocksGame({ paused, onScore, onRestart }: GameProps) {
  const [grid, setGrid] = useState<number[][]>(() => Array.from({ length: 8 }, () => Array(8).fill(0)));
  const [tray, setTray] = useState<(Shape | null)[]>(() => [SHAPES[1], SHAPES[6], SHAPES[4]]);
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const [started, setStarted] = useState(false);
  const [ghost, setGhost] = useState<{ index: number; x: number; y: number; r: number; c: number; ok: boolean } | null>(null);
  const dragRef = useRef<{ index: number; r: number; c: number; ok: boolean } | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const scoreRef = useLatest(onScore);

  const colors = [INK, MID, SOFT];

  const place = (index: number, r: number, c: number) => {
    const shape = tray[index];
    if (!shape || !fits(grid, shape, r, c) || paused) return false;
    const next = grid.map((row) => row.slice());
    const color = (index % 2) + 1;
    for (const [dr, dc] of shape) next[r + dr][c + dc] = color;
    const fullRows = next.map((row) => row.every((cell) => cell)).map((full, i) => (full ? i : -1)).filter((i) => i >= 0);
    const fullCols = Array.from({ length: 8 }, (_, col) => next.every((row) => row[col])).map((full, i) => (full ? i : -1)).filter((i) => i >= 0);
    for (const row of fullRows) next[row] = Array(8).fill(0);
    for (const col of fullCols) for (let row = 0; row < 8; row += 1) next[row][col] = 0;
    const cleared = fullRows.length * 8 + fullCols.length * 8;
    const gained = shape.length * 10 + cleared * 12;
    const total = score + gained;
    const nextTray = tray.map((piece, i) => (i === index ? null : piece));
    const refilled = nextTray.every((piece) => !piece) ? [randomShape(), randomShape(), randomShape()] : nextTray;
    setGrid(next);
    setTray(refilled);
    setScore(total);
    scoreRef.current(total);
    setStarted(true);
    fx(cleared ? "score" : "tap");
    const alive = refilled.filter((piece): piece is Shape => piece != null);
    if (alive.length && alive.every((piece) => !anyFit(next, piece))) {
      setOver(true);
      fx("fail");
    }
    return true;
  };

  const cellFromPoint = (clientX: number, clientY: number) => {
    const rect = gridRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const size = rect.width / 8;
    const x = clientX;
    const y = clientY - size * 1.6;
    return {
      c: Math.floor((x - rect.left) / size),
      r: Math.floor((y - rect.top) / size),
      x: clientX,
      y: clientY,
    };
  };

  return (
    <div className="relative flex h-full flex-col px-3 pt-2 pb-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm text-dim">줄이나 칸이 차면 사라져요</p>
        <p className="text-2xl font-black text-ember">{score}</p>
      </div>
      <div ref={gridRef} className="mx-auto grid aspect-square w-full max-w-[420px] grid-cols-8 gap-1">
        {grid.flat().map((cell, index) => {
          const r = Math.floor(index / 8);
          const c = index % 8;
          const preview = ghost?.ok && ghost && tray[ghost.index]?.some(([dr, dc]) => ghost.r + dr === r && ghost.c + dc === c);
          return (
            <div
              key={index}
              className="rounded-sm"
              style={{ background: preview ? MID : cell ? colors[cell - 1] : SOFT }}
            />
          );
        })}
      </div>
      <div className="mt-3 grid flex-1 grid-cols-3 items-end gap-2">
        {tray.map((shape, index) => (
          <button
            key={index}
            type="button"
            className="grid h-24 place-items-center rounded-2xl bg-panel"
            disabled={!shape || paused}
            aria-label={shape ? "블록 조각" : "빈 칸"}
            onPointerDown={(event) => {
              if (!shape) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              const hit = cellFromPoint(event.clientX, event.clientY);
              const next = { index, x: event.clientX, y: event.clientY, r: hit?.r ?? -1, c: hit?.c ?? -1, ok: !!hit && fits(grid, shape, hit.r, hit.c) };
              dragRef.current = next;
              setGhost(next);
            }}
            onPointerMove={(event) => {
              if (!shape || dragRef.current?.index !== index) return;
              const hit = cellFromPoint(event.clientX, event.clientY);
              const next = {
                index,
                x: event.clientX,
                y: event.clientY,
                r: hit?.r ?? -1,
                c: hit?.c ?? -1,
                ok: !!hit && fits(grid, shape, hit.r, hit.c),
              };
              dragRef.current = next;
              setGhost(next);
            }}
            onPointerUp={() => {
              const drag = dragRef.current;
              if (drag?.index === index && drag.ok) place(index, drag.r, drag.c);
              dragRef.current = null;
              setGhost(null);
            }}
          >
            {shape ? (
              <span className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${Math.max(...shape.map(([, c]) => c)) + 1}, 14px)` }}>
                {Array.from({ length: (Math.max(...shape.map(([r]) => r)) + 1) * (Math.max(...shape.map(([, c]) => c)) + 1) }, (_, i) => {
                  const cols = Math.max(...shape.map(([, c]) => c)) + 1;
                  const r = Math.floor(i / cols);
                  const c = i % cols;
                  const on = shape.some(([dr, dc]) => dr === r && dc === c);
                  return <span key={i} className="h-3.5 w-3.5" style={{ background: on ? colors[index % colors.length] : "transparent" }} />;
                })}
              </span>
            ) : null}
          </button>
        ))}
      </div>
      {ghost && tray[ghost.index] ? (
        <div className="pointer-events-none fixed z-30" style={{ left: ghost.x - 20, top: ghost.y - 72 }}>
          <span className="text-xs font-bold text-cream">{ghost.ok ? "놓을 수 있어요" : ""}</span>
        </div>
      ) : null}
      {!started && !over ? <Hint>조각을 끌어 8칸 판에 놓으세요</Hint> : null}
      {over ? <ResultCard title="놓을 곳이 없어요" detail={`${score}점`} onRestart={onRestart} /> : null}
    </div>
  );
}
