"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { Hint, ResultCard } from "@/components/result-card";
import { fx } from "@/lib/feedback";
import { INK, LCD, MID, SOFT } from "@/lib/dmg";
import { mulberry32 } from "@/lib/rng";
import type { GameProps } from "@/lib/types";

type Board = number[][];
type State = {
  board: Board;
  score: number;
  delta: number;
  moveId: number;
  merged: number[];
  prev: { board: Board; score: number } | null;
  undos: number;
  over: boolean;
  won: boolean;
  started: boolean;
};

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
  if (!cells.length) return { board, at: -1 };
  const [r, c] = cells[Math.floor(rnd() * cells.length)];
  const next = board.map((row) => row.slice());
  next[r][c] = rnd() < 0.9 ? 2 : 4;
  return { board: next, at: r * 4 + c };
}

function openingBoard() {
  const rnd = mulberry32(2048);
  const first = spawn(emptyBoard(), rnd);
  return spawn(first.board, rnd).board;
}

function slide(line: number[]) {
  const nums = line.filter((value) => value);
  const out: number[] = [];
  const mergedAt: number[] = [];
  let score = 0;
  for (let i = 0; i < nums.length; i += 1) {
    if (nums[i] === nums[i + 1]) {
      const value = nums[i] * 2;
      mergedAt.push(out.length);
      out.push(value);
      score += value;
      i += 1;
    } else out.push(nums[i]);
  }
  while (out.length < 4) out.push(0);
  return { line: out, score, mergedAt };
}

function move(board: Board, dir: "left" | "right" | "up" | "down") {
  let score = 0;
  const next = emptyBoard();
  const merged: number[] = [];
  const horizontal = dir === "left" || dir === "right";
  const reversed = dir === "right" || dir === "down";
  for (let i = 0; i < 4; i += 1) {
    const line: number[] = [];
    for (let j = 0; j < 4; j += 1) {
      line.push(horizontal ? board[i][j] : board[j][i]);
    }
    if (reversed) line.reverse();
    const slid = slide(line);
    score += slid.score;
    if (reversed) slid.line.reverse();
    for (const pos of slid.mergedAt) {
      const idx = reversed ? 3 - pos : pos;
      merged.push(horizontal ? i * 4 + idx : idx * 4 + i);
    }
    for (let j = 0; j < 4; j += 1) {
      if (horizontal) next[i][j] = slid.line[j];
      else next[j][i] = slid.line[j];
    }
  }
  const changed = next.some((row, r) => row.some((value, c) => value !== board[r][c]));
  if (!changed) return { board, score: 0, changed: false, merged: [] as number[] };
  const spawned = spawn(next);
  if (spawned.at >= 0) merged.push(spawned.at);
  return { board: spawned.board, score, changed: true, merged };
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
  const [state, setState] = useState<State>(() => ({
    board: openingBoard(),
    score: 0,
    delta: 0,
    moveId: 0,
    merged: [],
    prev: null,
    undos: 3,
    over: false,
    won: false,
    started: false,
  }));
  const scoreRef = useLatest(onScore);
  const startRef = useRef<{ x: number; y: number } | null>(null);

  const act = useCallback(
    (dir: "left" | "right" | "up" | "down") => {
      if (paused || state.over) return;
      const result = move(state.board, dir);
      if (!result.changed) {
        fx("hit");
        return;
      }
      const total = state.score + result.score;
      const hit2048 = !state.won && result.board.some((row) => row.includes(2048));
      const stuck = !canMove(result.board);
      if (result.score) {
        scoreRef.current(total);
        fx(hit2048 ? "win" : "score");
      } else {
        fx("tap");
      }
      if (stuck) fx("fail");
      setState({
        board: result.board,
        score: total,
        delta: result.score,
        moveId: state.moveId + 1,
        merged: result.merged,
        prev: { board: state.board, score: state.score },
        undos: state.undos,
        over: stuck,
        won: state.won || hit2048,
        started: true,
      });
    },
    [paused, state, scoreRef],
  );

  const undo = () => {
    if (paused || !state.prev || state.undos <= 0) return;
    fx("tap");
    setState({
      ...state,
      board: state.prev.board,
      score: state.prev.score,
      delta: 0,
      merged: [],
      prev: null,
      undos: state.undos - 1,
      over: false,
    });
  };

  const actRef = useLatest(act);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const k = event.key.toLowerCase();
      const dir =
        event.key === "ArrowLeft" || k === "a" ? "left" :
        event.key === "ArrowRight" || k === "d" ? "right" :
        event.key === "ArrowUp" || k === "w" ? "up" :
        event.key === "ArrowDown" || k === "s" ? "down" : null;
      if (!dir) return;
      event.preventDefault();
      actRef.current(dir);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [actRef]);

  const maxTile = Math.max(...state.board.flat());

  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-3 px-4">
      <div className="flex w-full max-w-[380px] items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-dim">최고 타일 {maxTile}</p>
          <p className="text-2xl font-black text-ember">
            {state.score.toLocaleString("ko-KR")}
            {state.delta > 0 ? (
              <span key={state.moveId} className="gb-pop ml-2 inline-block text-sm font-black text-accent">
                +{state.delta}
              </span>
            ) : null}
          </p>
        </div>
        <button
          type="button"
          className="film-btn ghost text-xs"
          disabled={paused || !state.prev || state.undos <= 0}
          onClick={undo}
        >
          되돌리기 ({state.undos})
        </button>
      </div>
      <div
        className="grid w-full max-w-[380px] grid-cols-4 gap-2 bg-panel p-2 touch-none"
        style={{ border: `4px solid ${INK}` }}
        onPointerDown={(event) => {
          startRef.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerUp={(event) => {
          const start = startRef.current;
          startRef.current = null;
          if (!start) return;
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          if (Math.hypot(dx, dy) < 22) return;
          if (Math.abs(dx) > Math.abs(dy)) act(dx > 0 ? "right" : "left");
          else act(dy > 0 ? "down" : "up");
        }}
      >
        {state.board.flat().map((value, index) => {
          const pop = state.merged.includes(index);
          const fontSize = value >= 1024 ? "text-base" : value >= 128 ? "text-lg" : "text-2xl";
          return (
            <div
              key={pop ? `${index}-${state.moveId}` : index}
              className={`grid aspect-square place-items-center font-black ${fontSize} ${pop ? "gb-pop" : ""}`}
              style={{
                background: value === 0 ? SOFT : value >= 1024 ? INK : value >= 128 ? MID : LCD,
                color: value === 0 ? "transparent" : value >= 128 ? LCD : INK,
                boxShadow:
                  value > 0 && value < 128
                    ? `inset 0 0 0 3px ${value >= 16 ? INK : MID}`
                    : value >= 1024
                      ? `inset 0 0 0 3px ${SOFT}`
                      : undefined,
              }}
            >
              {value || ""}
            </div>
          );
        })}
      </div>
      {!state.started && !state.over ? <Hint>밀어서 같은 수를 합치세요</Hint> : null}
      {state.over ? (
        <ResultCard title="더 못 움직여요" detail={`${state.score.toLocaleString("ko-KR")}점 · 최고 ${maxTile}`} onRestart={onRestart} />
      ) : null}
      {state.won && !state.over ? <p className="text-sm font-bold text-cream">2048 달성! 계속 도전할 수 있어요.</p> : null}
    </div>
  );
}
