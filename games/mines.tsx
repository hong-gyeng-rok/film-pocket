"use client";

import { useRef, useEffect, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { PixelIcon } from "@/components/pixel-icon";
import { fx } from "@/lib/feedback";
import { INK, LCD, MID, SOFT } from "@/lib/dmg";
import { UI } from "@/lib/glyphs";
import type { GameProps } from "@/lib/types";

type Cell = { mine: boolean; open: boolean; flag: boolean; n: number };

const SIZE = 9;
const MINES = 10;

function neighbors(index: number) {
  const r = Math.floor(index / SIZE);
  const c = index % SIZE;
  const cells: number[] = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (!dr && !dc) continue;
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && cc >= 0 && rr < SIZE && cc < SIZE) cells.push(rr * SIZE + cc);
    }
  }
  return cells;
}

function makeBoard(safe: number) {
  const banned = new Set([safe, ...neighbors(safe)]);
  const board: Cell[] = Array.from({ length: SIZE * SIZE }, () => ({ mine: false, open: false, flag: false, n: 0 }));
  let placed = 0;
  while (placed < MINES) {
    const index = Math.floor(Math.random() * board.length);
    if (board[index].mine || banned.has(index)) continue;
    board[index].mine = true;
    placed += 1;
  }
  board.forEach((cell, index) => {
    if (cell.mine) return;
    cell.n = neighbors(index).filter((near) => board[near].mine).length;
  });
  return board;
}

function flood(board: Cell[], index: number) {
  const next = board.map((cell) => ({ ...cell }));
  const stack = [index];
  while (stack.length) {
    const current = stack.pop() ?? 0;
    const cell = next[current];
    if (cell.open || cell.flag) continue;
    cell.open = true;
    if (cell.n === 0 && !cell.mine) {
      for (const near of neighbors(current)) if (!next[near].open) stack.push(near);
    }
  }
  return next;
}

export function MinesGame({ paused, onScore, onRestart }: GameProps) {
  const [board, setBoard] = useState<Cell[] | null>(null);
  const [dead, setDead] = useState(false);
  const [won, setWon] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const scoreRef = useLatest(onScore);
  const startedRef = useRef<number | null>(null);
  const hold = useRef<number | null>(null);

  useEffect(() => {
    if (!startedAt || dead || won || paused) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [startedAt, dead, won, paused]);

  const seconds = startedAt ? (now - startedAt) / 1000 : 0;
  const flags = board?.filter((cell) => cell.flag).length ?? 0;

  const reveal = (index: number) => {
    if (paused || dead || won) return;
    setBoard((current) => {
      const base = current ?? makeBoard(index);
      if (base[index].open || base[index].flag) return base;
      if (!current) {
        const stamp = Date.now();
        startedRef.current = stamp;
        setStartedAt(stamp);
        setNow(stamp);
      }
      if (base[index].mine) {
        const blown = base.map((cell) => ({ ...cell, open: cell.open || cell.mine }));
        setDead(true);
        fx("fail");
        return blown;
      }
      const opened = flood(base, index);
      const safe = opened.filter((cell) => !cell.mine).length;
      const shown = opened.filter((cell) => cell.open && !cell.mine).length;
      if (shown === safe) {
        setWon(true);
        const time = (Date.now() - (startedRef.current ?? Date.now())) / 1000;
        scoreRef.current(Math.max(0.1, time));
        fx("win");
      } else fx("tap");
      return opened;
    });
  };

  const flag = (index: number) => {
    if (!board || paused || dead || won || board[index].open) return;
    setBoard(board.map((cell, i) => (i === index ? { ...cell, flag: !cell.flag } : cell)));
    fx("hit");
  };

  return (
    <div className="relative flex h-full flex-col px-3 pt-2">
      <div className="mb-2 flex items-center justify-between text-sm font-bold">
        <span className="text-ember">지뢰 {MINES - flags}</span>
        <span>{startedAt ? `${seconds.toFixed(1)}초` : "0.0초"}</span>
      </div>
      <div className="grid flex-1 grid-cols-9 gap-1" style={{ alignContent: "center" }}>
        {(board ?? Array.from({ length: 81 }, () => ({ mine: false, open: false, flag: false, n: 0 }))).map((cell, index) => (
          <button
            key={index}
            type="button"
            className="cell-btn aspect-square text-sm"
            style={{
              background: cell.open ? (cell.mine ? INK : SOFT) : MID,
              color: cell.open && !cell.mine ? INK : LCD,
            }}
            aria-label={cell.flag ? "깃발" : cell.open ? (cell.mine ? "지뢰" : `${cell.n || "빈"} 칸`) : "닫힌 칸"}
            onPointerDown={() => {
              if (hold.current) window.clearTimeout(hold.current);
              hold.current = window.setTimeout(() => {
                hold.current = null;
                flag(index);
              }, 420);
            }}
            onPointerUp={() => {
              if (hold.current) {
                window.clearTimeout(hold.current);
                hold.current = null;
                reveal(index);
              }
            }}
            onPointerLeave={() => {
              if (hold.current) {
                window.clearTimeout(hold.current);
                hold.current = null;
              }
            }}
            onContextMenu={(event) => event.preventDefault()}
          >
            {cell.flag && !cell.open ? <PixelIcon rows={UI.flag} scale={2} /> : cell.open ? (cell.mine ? <PixelIcon rows={UI.mine} scale={2} /> : cell.n || "") : ""}
          </button>
        ))}
      </div>
      {!board && !dead ? <Hint>탭하면 열고, 길게 누르면 깃발</Hint> : null}
      {dead ? <ResultCard title="지뢰예요" detail="첫 칸은 항상 안전해요" onRestart={onRestart} /> : null}
      {won ? <ResultCard title="다 찾았어요" detail={`${seconds.toFixed(1)}초`} onRestart={onRestart} /> : null}
    </div>
  );
}
