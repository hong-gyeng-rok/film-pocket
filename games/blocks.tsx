"use client";

import { useMemo, useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { INK, LCD, MID, SOFT } from "@/lib/dmg";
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

function fairRefill(grid: number[][]): Shape[] {
  const trio = [randomShape(), randomShape(), randomShape()];
  if (trio.some((s) => anyFit(grid, s))) return trio;
  const playable = SHAPES.filter((s) => anyFit(grid, s));
  if (playable.length) {
    trio[Math.floor(Math.random() * 3)] = playable[Math.floor(Math.random() * playable.length)];
  }
  return trio;
}

function previewClears(grid: number[][], shape: Shape, r: number, c: number) {
  const rows = new Set<number>();
  const cols = new Set<number>();
  const placed = new Set(shape.map(([dr, dc]) => `${r + dr},${c + dc}`));
  for (let rr = 0; rr < 8; rr += 1) {
    let full = true;
    for (let cc = 0; cc < 8; cc += 1) {
      if (grid[rr][cc] === 0 && !placed.has(`${rr},${cc}`)) {
        full = false;
        break;
      }
    }
    if (full) rows.add(rr);
  }
  for (let cc = 0; cc < 8; cc += 1) {
    let full = true;
    for (let rr = 0; rr < 8; rr += 1) {
      if (grid[rr][cc] === 0 && !placed.has(`${rr},${cc}`)) {
        full = false;
        break;
      }
    }
    if (full) cols.add(cc);
  }
  return { rows, cols };
}

export function BlocksGame({ paused, onScore, onRestart }: GameProps) {
  const [grid, setGrid] = useState<number[][]>(() => Array.from({ length: 8 }, () => Array(8).fill(0)));
  const [tray, setTray] = useState<(Shape | null)[]>(() => [SHAPES[1], SHAPES[6], SHAPES[4]]);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [banner, setBanner] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const [started, setStarted] = useState(false);
  const [ghost, setGhost] = useState<{ index: number; x: number; y: number; r: number; c: number; ok: boolean } | null>(null);
  const dragRef = useRef<{ index: number; r: number; c: number; ok: boolean; moved: boolean; sx: number; sy: number } | null>(null);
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
    const lines = fullRows.length + fullCols.length;
    const nextCombo = lines > 0 ? combo + 1 : 0;
    const linePoints = lines > 0 ? lines * 80 + (lines > 1 ? (lines - 1) * 60 : 0) + (nextCombo > 1 ? nextCombo * 40 : 0) : 0;
    const gained = shape.length * 10 + linePoints;
    const total = score + gained;
    const nextTray = tray.map((piece, i) => (i === index ? null : piece));
    const refilled = nextTray.every((piece) => !piece) ? fairRefill(next) : nextTray;
    setGrid(next);
    setTray(refilled);
    setScore(total);
    setCombo(nextCombo);
    setSelected(null);
    if (lines > 0) {
      setBanner(
        lines >= 2 && nextCombo >= 2
          ? `${lines}줄 동시 · 콤보 ×${nextCombo}! +${gained}`
          : lines >= 2
            ? `${lines}줄 동시! +${gained}`
            : nextCombo >= 2
              ? `연속 콤보 ×${nextCombo}! +${gained}`
              : `줄 완성! +${gained}`,
      );
    } else {
      setBanner("");
    }
    scoreRef.current(total);
    setStarted(true);
    fx(lines >= 2 || nextCombo >= 2 ? "win" : lines > 0 ? "score" : "tap");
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

  const clearHint = useMemo(() => {
    if (!ghost?.ok) return null;
    const shape = tray[ghost.index];
    if (!shape) return null;
    return previewClears(grid, shape, ghost.r, ghost.c);
  }, [ghost, tray, grid]);

  return (
    <div className="relative flex h-full flex-col px-3 pt-2 pb-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="truncate text-xs font-bold text-dim">
          {banner || (selected != null ? "판의 놓을 칸을 탭하세요" : "드래그하거나 탭해서 놓으세요")}
        </p>
        <p className="text-2xl font-black text-ember">{score.toLocaleString("ko-KR")}</p>
      </div>
      <div
        ref={gridRef}
        className="mx-auto grid aspect-square w-full max-w-[420px] grid-cols-8 gap-1 bg-panel p-1"
        style={{ border: `3px solid ${INK}` }}
      >
        {grid.flat().map((cell, index) => {
          const r = Math.floor(index / 8);
          const c = index % 8;
          const preview = ghost?.ok && ghost && tray[ghost.index]?.some(([dr, dc]) => ghost.r + dr === r && ghost.c + dc === c);
          const willClear = clearHint != null && (clearHint.rows.has(r) || clearHint.cols.has(c));
          return (
            <button
              key={index}
              type="button"
              aria-label={`${r + 1}행 ${c + 1}열`}
              className="block h-full w-full border-0 p-0"
              style={{
                background: willClear ? INK : preview ? MID : cell ? colors[cell - 1] : LCD,
                boxShadow: willClear ? `inset 0 0 0 2px ${LCD}` : cell ? `inset 0 0 0 1px ${SOFT}` : undefined,
              }}
              onClick={() => {
                if (selected != null) place(selected, r, c);
              }}
            />
          );
        })}
      </div>
      <div className="mt-3 grid flex-1 grid-cols-3 items-end gap-2">
        {tray.map((shape, index) => {
          const isSelected = selected === index;
          const usable = shape != null && anyFit(grid, shape);
          return (
            <button
              key={index}
              type="button"
              className="grid h-24 place-items-center bg-panel touch-none"
              style={{
                border: `3px solid ${isSelected ? INK : MID}`,
                opacity: shape && !usable ? 0.45 : 1,
                boxShadow: isSelected ? `inset 0 0 0 2px ${LCD}` : undefined,
              }}
              disabled={!shape || paused}
              aria-label={shape ? "블록 조각" : "빈 칸"}
              aria-pressed={isSelected}
              onPointerDown={(event) => {
                if (!shape) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                const hit = cellFromPoint(event.clientX, event.clientY);
                const ok = !!hit && fits(grid, shape, hit.r, hit.c);
                dragRef.current = { index, r: hit?.r ?? -1, c: hit?.c ?? -1, ok, moved: false, sx: event.clientX, sy: event.clientY };
                setGhost({ index, x: event.clientX, y: event.clientY, r: hit?.r ?? -1, c: hit?.c ?? -1, ok });
              }}
              onPointerMove={(event) => {
                if (!shape || dragRef.current?.index !== index) return;
                const moved = dragRef.current.moved || Math.hypot(event.clientX - dragRef.current.sx, event.clientY - dragRef.current.sy) > 8;
                const hit = cellFromPoint(event.clientX, event.clientY);
                const ok = !!hit && fits(grid, shape, hit.r, hit.c);
                dragRef.current = { ...dragRef.current, r: hit?.r ?? -1, c: hit?.c ?? -1, ok, moved };
                setGhost({ index, x: event.clientX, y: event.clientY, r: hit?.r ?? -1, c: hit?.c ?? -1, ok });
              }}
              onPointerUp={() => {
                const drag = dragRef.current;
                if (drag?.index === index) {
                  if (drag.ok) place(index, drag.r, drag.c);
                  else if (!drag.moved) setSelected((cur) => (cur === index ? null : index));
                }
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
                    return <span key={i} className="h-3.5 w-3.5" style={{ background: on ? colors[index % 2] : "transparent" }} />;
                  })}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {ghost && tray[ghost.index] ? (
        <div
          className="pointer-events-none fixed z-30 border-2 p-1"
          style={{
            left: ghost.x - 24,
            top: ghost.y - 84,
            background: LCD,
            borderColor: INK,
            opacity: ghost.ok ? 1 : 0.65,
          }}
        >
          {(() => {
            const shape = tray[ghost.index]!;
            const cols = Math.max(...shape.map(([, c]) => c)) + 1;
            const rows = Math.max(...shape.map(([r]) => r)) + 1;
            return (
              <span className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${cols}, 10px)` }}>
                {Array.from({ length: rows * cols }, (_, i) => {
                  const r = Math.floor(i / cols);
                  const c = i % cols;
                  const on = shape.some(([dr, dc]) => dr === r && dc === c);
                  return <span key={i} className="h-2.5 w-2.5" style={{ background: on ? INK : "transparent" }} />;
                })}
              </span>
            );
          })()}
        </div>
      ) : null}
      {!started && !over ? <Hint>조각을 끌어 놓거나 탭으로 선택해 배치하세요</Hint> : null}
      {over ? <ResultCard title="놓을 곳이 없어요" detail={`${score.toLocaleString("ko-KR")}점`} onRestart={onRestart} /> : null}
    </div>
  );
}
