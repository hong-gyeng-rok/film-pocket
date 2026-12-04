"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { INK, LCD, MID, SOFT } from "@/lib/dmg";
import { fx } from "@/lib/feedback";
import { hashString, localDateKey } from "@/lib/rng";
import { writeBlob } from "@/lib/storage";
import { createSudoku } from "@/lib/sudoku";
import { sudokuBoxClass } from "@/lib/sudoku-grid";
import { useLatest } from "@/lib/use-latest";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

type Save = {
  daily?: { date: string; entries: number[]; notes?: number[][] };
  practice?: { seed: number; entries: number[]; notes?: number[][] };
  solved?: string;
};

type LegacyPuzzlesSave = {
  sudoku?: { date: string; entries: number[] };
  sudokuPractice?: { seed: number; entries: number[] };
  solved?: { sudoku?: string };
};

const EMPTY_SAVE: Save = {};

function emptyNotes(): number[][] {
  return Array.from({ length: 81 }, () => []);
}

function samePeer(a: number, b: number) {
  const ar = Math.floor(a / 9);
  const ac = a % 9;
  const br = Math.floor(b / 9);
  const bc = b % 9;
  return ar === br || ac === bc || (Math.floor(ar / 3) === Math.floor(br / 3) && Math.floor(ac / 3) === Math.floor(bc / 3));
}

export function SudokuGame({ paused, onScore, onProgress }: GameProps) {
  const [mode, setMode] = useState<"daily" | "practice">("daily");
  const [pencil, setPencil] = useState(false);
  const blobs = useSave().blobs;
  const save = useMemo<Save>(() => {
    const direct = blobs.sudoku as Save | undefined;
    if (direct) return direct;
    const legacy = blobs.puzzles as LegacyPuzzlesSave | undefined;
    if (!legacy) return EMPTY_SAVE;
    return {
      daily: legacy.sudoku,
      practice: legacy.sudokuPractice,
      solved: legacy.solved?.sudoku,
    };
  }, [blobs.sudoku, blobs.puzzles]);
  const setSave = useCallback((next: Save) => writeBlob("sudoku", next), []);
  const scoreRef = useLatest(onScore);
  const progressRef = useLatest(onProgress);

  const date = localDateKey();
  const dailySeed = hashString(`sudoku-${date}`);
  const [practiceSeed, setPracticeSeed] = useState(() => (Math.random() * 1e9) >>> 0);
  const seed = mode === "daily" ? dailySeed : save.practice?.seed ?? practiceSeed;
  const [pack, setPack] = useState<{ seed: number; board: { puzzle: number[]; solution: number[] } } | null>(null);
  const [picked, setPicked] = useState(0);
  const puzzle = pack?.seed === seed ? pack.board : null;

  useEffect(() => {
    const id = window.setTimeout(() => setPack({ seed, board: createSudoku(seed) }), 30);
    return () => window.clearTimeout(id);
  }, [seed]);

  useEffect(() => {
    const solved = save.solved === date;
    const started = save.daily?.date === date && save.daily.entries.some((value) => value !== 0);
    progressRef.current(solved ? "오늘 완료" : started ? "오늘 진행 중" : "아직 없음");
    scoreRef.current(solved ? 1 : 0);
  }, [save, date, progressRef, scoreRef]);

  const entries = useMemo(() => {
    if (mode === "daily") return save.daily?.date === date ? save.daily.entries : Array(81).fill(0);
    if (save.practice?.seed === seed) return save.practice.entries;
    return Array(81).fill(0);
  }, [save, mode, date, seed]);

  const notes = useMemo(() => {
    const raw =
      mode === "daily"
        ? save.daily?.date === date
          ? save.daily.notes
          : undefined
        : save.practice?.seed === seed
          ? save.practice.notes
          : undefined;
    return raw && raw.length === 81 ? raw : emptyNotes();
  }, [save, mode, date, seed]);

  const write = useCallback(
    (nextEntries: number[], nextNotes: number[][], solved = false) => {
      if (mode === "daily") {
        setSave({
          ...save,
          daily: { date, entries: nextEntries, notes: nextNotes },
          solved: solved ? date : save.solved,
        });
      } else {
        setSave({ ...save, practice: { seed, entries: nextEntries, notes: nextNotes } });
      }
    },
    [mode, save, date, seed, setSave],
  );

  const complete = puzzle
    ? puzzle.solution.every((value, index) => puzzle.puzzle[index] === value || entries[index] === value)
    : false;

  const put = useCallback(
    (value: number) => {
      if (paused || !puzzle || puzzle.puzzle[picked]) return;
      if (pencil && value > 0 && entries[picked] === 0) {
        const nextNotes = notes.map((cell) => cell.slice());
        const list = nextNotes[picked];
        const has = list.indexOf(value);
        if (has >= 0) list.splice(has, 1);
        else list.push(value);
        list.sort((a, b) => a - b);
        write(entries, nextNotes, false);
        fx("tap");
        return;
      }
      const next = entries.slice();
      next[picked] = value;
      const nextNotes = notes.map((cell, idx) => {
        if (idx === picked) return [];
        if (value > 0 && samePeer(picked, idx)) return cell.filter((n) => n !== value);
        return cell;
      });
      const won = puzzle.solution.every((answer, index) => puzzle.puzzle[index] === answer || next[index] === answer);
      write(next, nextNotes, won && mode === "daily");
      fx(won ? "win" : "tap");
    },
    [paused, puzzle, picked, pencil, entries, notes, write, mode],
  );

  const putRef = useLatest(put);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (paused) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (/^[1-9]$/.test(event.key)) {
        event.preventDefault();
        putRef.current(Number(event.key));
      } else if (event.key === "Backspace" || event.key === "Delete" || event.key === "0") {
        event.preventDefault();
        putRef.current(0);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setPicked((idx) => (idx % 9 === 0 ? idx + 8 : idx - 1));
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setPicked((idx) => (idx % 9 === 8 ? idx - 8 : idx + 1));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setPicked((idx) => (idx < 9 ? idx + 72 : idx - 9));
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        setPicked((idx) => (idx >= 72 ? idx - 72 : idx + 9));
      } else if (event.key === "n" || event.key === "N") {
        setPencil((on) => !on);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [paused, putRef]);

  const counts = useMemo(() => {
    const tally = Array(10).fill(0);
    if (!puzzle) return tally;
    for (let i = 0; i < 81; i += 1) {
      const value = puzzle.puzzle[i] || entries[i];
      if (value >= 1 && value <= 9) tally[value] += 1;
    }
    return tally;
  }, [puzzle, entries]);

  const pickedValue = puzzle ? puzzle.puzzle[picked] || entries[picked] : 0;

  return (
    <div className="scroll-pad">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={mode === "daily" ? "film-btn" : "film-btn ghost"} onClick={() => setMode("daily")}>
          오늘
        </button>
        <button type="button" className={mode === "practice" ? "film-btn" : "film-btn ghost"} onClick={() => setMode("practice")}>
          연습
        </button>
      </div>
      {!puzzle ? (
        <p className="text-center text-dim">오늘 판을 깎는 중</p>
      ) : (
        <section className="flex flex-col gap-3">
          <div className="mx-auto grid w-full max-w-[420px] grid-cols-9">
            {puzzle.solution.map((_, index) => {
              const given = puzzle.puzzle[index];
              const value = given || entries[index];
              const conflict = value !== 0 && !given && conflicts(puzzle.puzzle, entries, index);
              const isPicked = index === picked;
              const isSameNum = pickedValue > 0 && value === pickedValue && !isPicked;
              const isPeer = !isPicked && samePeer(picked, index);
              const cellNotes = value === 0 ? notes[index] : [];
              const bg = isPicked ? INK : isSameNum ? MID : given ? SOFT : isPeer ? SOFT : LCD;
              const fg = isPicked || isSameNum ? LCD : conflict ? MID : INK;
              return (
                <button
                  key={index}
                  type="button"
                  className={`cell-btn aspect-square min-h-0 text-sm ${sudokuBoxClass(index)} ${conflict ? "gb-blink" : ""}`}
                  style={{
                    background: bg,
                    color: fg,
                    fontWeight: given ? 900 : 700,
                    boxShadow: isPeer && !given && !isSameNum ? `inset 0 0 0 1px ${MID}` : undefined,
                  }}
                  disabled={paused}
                  onClick={() => setPicked(index)}
                >
                  {value ? (
                    value
                  ) : cellNotes.length ? (
                    <span className="sudo-notes">
                      {Array.from({ length: 9 }, (_, n) => (
                        <span key={n}>{cellNotes.includes(n + 1) ? n + 1 : ""}</span>
                      ))}
                    </span>
                  ) : (
                    ""
                  )}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className={!pencil ? "film-btn" : "film-btn ghost"}
              aria-pressed={!pencil}
              disabled={paused}
              onClick={() => setPencil(false)}
            >
              숫자 입력
            </button>
            <button
              type="button"
              className={pencil ? "film-btn" : "film-btn ghost"}
              aria-pressed={pencil}
              disabled={paused}
              onClick={() => setPencil(true)}
            >
              메모 {pencil ? "켜짐" : "꺼짐"}
            </button>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {Array.from({ length: 9 }, (_, index) => {
              const num = index + 1;
              const left = Math.max(0, 9 - counts[num]);
              return (
                <button
                  key={num}
                  type="button"
                  className="keycap flex flex-col items-center justify-center py-1 leading-tight"
                  style={left === 0 ? { opacity: 0.45 } : undefined}
                  disabled={paused}
                  onClick={() => put(num)}
                >
                  <span className="text-base font-black">{num}</span>
                  <span className="text-[10px] font-bold">{left === 0 ? "완" : left}</span>
                </button>
              );
            })}
            <button type="button" className="keycap text-xs" disabled={paused} onClick={() => put(0)}>
              지움
            </button>
          </div>
          {complete ? <p className="panel p-3 text-center font-black text-ember">칸이 다 맞았어요!</p> : null}
          {mode === "practice" ? (
            <button
              type="button"
              className="film-btn ghost"
              disabled={paused}
              onClick={() => {
                const next = (Math.random() * 1e9) >>> 0;
                setPracticeSeed(next);
                setSave({ ...save, practice: { seed: next, entries: Array(81).fill(0), notes: emptyNotes() } });
              }}
            >
              새 연습
            </button>
          ) : null}
        </section>
      )}
    </div>
  );
}

function conflicts(puzzle: number[], entries: number[], index: number) {
  const value = entries[index];
  if (!value) return false;
  const row = Math.floor(index / 9);
  const col = index % 9;
  for (let i = 0; i < 9; i += 1) {
    const rowIndex = row * 9 + i;
    const colIndex = i * 9 + col;
    const rowValue = puzzle[rowIndex] || entries[rowIndex];
    const colValue = puzzle[colIndex] || entries[colIndex];
    if (i !== col && rowValue === value) return true;
    if (i !== row && colValue === value) return true;
  }
  const br = Math.floor(row / 3) * 3;
  const bc = Math.floor(col / 3) * 3;
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      const at = (br + r) * 9 + bc + c;
      if (at !== index && (puzzle[at] || entries[at]) === value) return true;
    }
  }
  return false;
}
