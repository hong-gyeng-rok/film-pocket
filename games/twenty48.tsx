"use client";

import { useRef, useEffect, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { INK, LCD, MID, SOFT } from "@/lib/dmg";
import { mulberry32 } from "@/lib/rng";
import type { GameProps } from "@/lib/types";

type Board = number[][];

function emptyBoard(): Board {
  return Array.from({ length: 4 }, () => Array(4).fill(0));
}

function blanks(board: Board) {
  const cells: [number, number][] = [];
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) if (board[r][c] === 0) cells.push([r, c]);
  }
  return cells;
}

function spawn(board: Board, rnd: () => number = Math.random) {
  const cells = blanks(board);
  if (!cells.length) return board;
  const [r, c] = cells[Math.floor(rnd() * cells.length)];
  const next = board.map((row) => row.slice());
  next[r][c] = rnd() < 0.9 ? 2 : 4;
  return next;
}

function openingBoard() {
  const rnd = mulberry32(2048);
  return spawn(spawn(emptyBoard(), rnd), rnd);
}

function slide(line: number[]) {
  const nums = line.filter((value) => value);
  const out: number[] = [];
  let score = 0;
  for (let i = 0; i < nums.length; i += 1) {
    if (nums[i] === nums[i + 1]) {
      const value = nums[i] * 2;
      out.push(value);
      score += value;
      i += 1;
    } else out.push(nums[i]);
  }
  while (out.length < 4) out.push(0);
  return { line: out, score };
}

function move(board: Board, dir: "left" | "right" | "up" | "down") {
  let score = 0;
  const next = emptyBoard();
  const horizontal = dir === "left" || dir === "right";
  for (let i = 0; i < 4; i += 1) {
    const line: number[] = [];
    for (let j = 0; j < 4; j += 1) {
      line.push(horizontal ? board[i][j] : board[j][i]);
    }
    if (dir === "right" || dir === "down") line.reverse();
    const slid = slide(line);
    score += slid.score;
    if (dir === "right" || dir === "down") slid.line.reverse();
    for (let j = 0; j < 4; j += 1) {
      if (horizontal) next[i][j] = slid.line[j];
      else next[j][i] = slid.line[j];
    }
  }
  const changed = next.some((row, r) => row.some((value, c) => value !== board[r][c]));
  return { board: changed ? spawn(next) : board, score, changed };
}

function canMove(board: Board) {
  if (blanks(board).length) return true;
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      if (c < 3 && board[r][c] === board[r][c + 1]) return true;
      if (r < 3 && board[r][c] === board[r + 1][c]) return true;
    }
  }
  return false;
}

export function Twenty48Game({ paused, onScore, onRestart }: GameProps) {
  const [board, setBoard] = useState<Board>(openingBoard);
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const [won, setWon] = useState(false);
  const [started, setStarted] = useState(false);
  const scoreRef = useLatest(onScore);
  const startRef = useRef<{ x: number; y: number } | null>(null);

  const act = (dir: "left" | "right" | "up" | "down") => {
    if (paused || over) return;
    setStarted(true);
    setBoard((current) => {
      const result = move(current, dir);
      if (!result.changed) return current;
      const total = score + result.score;
      setScore(total);
      if (result.score) {
        scoreRef.current(total);
        fx(result.board.some((row) => row.includes(2048)) ? "win" : "score");
      } else fx("tap");
      if (!won && result.board.some((row) => row.includes(2048))) setWon(true);
      if (!canMove(result.board)) setOver(true);
      return result.board;
    });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const dir =
        event.key === "ArrowLeft" ? "left" :
        event.key === "ArrowRight" ? "right" :
        event.key === "ArrowUp" ? "up" :
        event.key === "ArrowDown" ? "down" : null;
      if (!dir) return;
      event.preventDefault();
      act(dir);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-4 px-4">
      <div className="flex w-full max-w-[380px] items-end justify-between">
        <p className="text-sm text-dim">같은 수를 포개세요</p>
        <p className="text-2xl font-black text-ember">{score}</p>
      </div>
      <div
        className="grid w-full max-w-[380px] grid-cols-4 gap-2 rounded-2xl bg-panel p-2"
        onPointerDown={(event) => {
          startRef.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerUp={(event) => {
          const start = startRef.current;
          if (!start) return;
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          if (Math.hypot(dx, dy) < 24) return;
          if (Math.abs(dx) > Math.abs(dy)) act(dx > 0 ? "right" : "left");
          else act(dy > 0 ? "down" : "up");
        }}
      >
        {board.flat().map((value, index) => (
          <div
            key={index}
            className="grid aspect-square place-items-center rounded-xl text-xl font-black"
            style={{
              background: value === 0 ? SOFT : value >= 1024 ? INK : value >= 128 ? MID : LCD,
              color: value === 0 ? "transparent" : value >= 128 ? LCD : INK,
              boxShadow: value > 0 && value < 128 ? `inset 0 0 0 3px ${value >= 16 ? MID : SOFT}` : undefined,
            }}
          >
            {value || ""}
          </div>
        ))}
      </div>
      {!started && !over ? <Hint>밀어서 같은 수를 합치세요</Hint> : null}
      {over ? <ResultCard title="더 못 움직여요" detail={`${score}점`} onRestart={onRestart} /> : null}
      {won && !over ? <p className="text-sm font-bold text-cream">2048을 만들었어요. 계속할 수 있어요.</p> : null}
    </div>
  );
}
