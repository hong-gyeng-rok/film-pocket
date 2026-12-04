"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { INK, LCD, SOFT } from "@/lib/dmg";
import { fx } from "@/lib/feedback";
import { createNonogram } from "@/lib/nonogram";
import { hashString, localDateKey } from "@/lib/rng";
import { writeBlob } from "@/lib/storage";
import { useLatest } from "@/lib/use-latest";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

type Save = {
  daily?: { date: string; marks: number[] };
  practice?: { seed: number; marks: number[] };
  solved?: string;
};

type LegacyPuzzlesSave = {
  nonogram?: { date: string; marks: number[] };
  nonogramPractice?: { seed: number; marks: number[] };
  solved?: { nonogram?: string };
};

const EMPTY_SAVE: Save = {};

function lineRuns(bits: boolean[]) {
  const runs: number[] = [];
  let streak = 0;
  for (const bit of bits) {
    if (bit) streak += 1;
    else if (streak > 0) {
      runs.push(streak);
      streak = 0;
    }
  }
  if (streak > 0) runs.push(streak);
  return runs.length ? runs : [0];
}

function sameRuns(a: number[], b: number[]) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export function NonogramGame({ paused, onScore, onProgress }: GameProps) {
  const [mode, setMode] = useState<"daily" | "practice">("daily");
  const [tool, setTool] = useState<1 | 2>(1);
  const dragValueRef = useRef<0 | 1 | 2 | null>(null);
  const blobs = useSave().blobs;
  const save = useMemo<Save>(() => {
    const direct = blobs.nonogram as Save | undefined;
    if (direct) return direct;
    const legacy = blobs.puzzles as LegacyPuzzlesSave | undefined;
    if (!legacy) return EMPTY_SAVE;
    return {
      daily: legacy.nonogram,
      practice: legacy.nonogramPractice,
      solved: legacy.solved?.nonogram,
    };
  }, [blobs.nonogram, blobs.puzzles]);
  const setSave = useCallback((next: Save) => writeBlob("nonogram", next), []);
  const scoreRef = useLatest(onScore);
  const progressRef = useLatest(onProgress);

  const date = localDateKey();
  const dailySeed = hashString(`nonogram-${date}`);
  const seed = mode === "daily" ? dailySeed : save.practice?.seed ?? dailySeed + 17;
  const puzzle = useMemo(() => createNonogram(seed), [seed]);
  const marks = useMemo(
    () =>
      mode === "daily"
        ? save.daily?.date === date
          ? save.daily.marks
          : Array(64).fill(0)
        : save.practice?.seed === seed
          ? save.practice.marks
          : Array(64).fill(0),
    [mode, save, date, seed],
  );

  useEffect(() => {
    const endDrag = () => {
      dragValueRef.current = null;
    };
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    return () => {
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
    };
  }, []);

  useEffect(() => {
    const solved = save.solved === date;
    const started = save.daily?.date === date && save.daily.marks.some((value) => value !== 0);
    progressRef.current(solved ? "오늘 완료" : started ? "오늘 진행 중" : "아직 없음");
    scoreRef.current(solved ? 1 : 0);
  }, [save, date, progressRef, scoreRef]);

  const won = puzzle.grid.every((row, r) => row.every((cell, c) => (cell ? marks[r * 8 + c] === 1 : marks[r * 8 + c] !== 1)));
  const targetFilled = useMemo(
    () => puzzle.grid.reduce((sum, row) => sum + row.filter(Boolean).length, 0),
    [puzzle],
  );
  const currentFilled = useMemo(() => marks.filter((m) => m === 1).length, [marks]);

  const rowDone = useMemo(
    () =>
      puzzle.rowClues.map((clue, r) =>
        sameRuns(
          lineRuns(Array.from({ length: 8 }, (_, c) => marks[r * 8 + c] === 1)),
          clue,
        ),
      ),
    [puzzle, marks],
  );

  const colDone = useMemo(
    () =>
      puzzle.colClues.map((clue, c) =>
        sameRuns(
          lineRuns(Array.from({ length: 8 }, (_, r) => marks[r * 8 + c] === 1)),
          clue,
        ),
      ),
    [puzzle, marks],
  );

  const applyMark = (index: number, value: 0 | 1 | 2) => {
    if (paused || marks[index] === value) return;
    const next = marks.slice();
    next[index] = value;
    const solved = puzzle.grid.every((row, r) => row.every((cell, c) => (cell ? next[r * 8 + c] === 1 : next[r * 8 + c] !== 1)));
    if (mode === "daily") {
      setSave({
        ...save,
        daily: { date, marks: next },
        solved: solved ? date : save.solved,
      });
    } else {
      setSave({ ...save, practice: { seed, marks: next } });
    }
    fx(solved ? "win" : "tap");
  };

  const startCell = (index: number) => {
    if (paused) return;
    const nextValue: 0 | 1 | 2 = marks[index] === tool ? 0 : tool;
    dragValueRef.current = nextValue;
    applyMark(index, nextValue);
  };

  const dragOverCell = (clientX: number, clientY: number) => {
    if (dragValueRef.current == null || paused) return;
    const target = document.elementFromPoint(clientX, clientY)?.closest("[data-nono-idx]");
    const raw = target?.getAttribute("data-nono-idx");
    if (raw == null) return;
    applyMark(Number(raw), dragValueRef.current);
  };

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
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between text-xs font-bold text-dim">
          <span>드래그로 여러 칸을 이어 칠해요</span>
          <span>
            칠함 {currentFilled}/{targetFilled}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button type="button" className={tool === 1 ? "film-btn" : "film-btn ghost"} onClick={() => setTool(1)}>
            ■ 칠하기
          </button>
          <button type="button" className={tool === 2 ? "film-btn" : "film-btn ghost"} onClick={() => setTool(2)}>
            × 가리기
          </button>
          <button
            type="button"
            className="film-btn ghost"
            disabled={paused}
            onClick={() => {
              const blank = Array(64).fill(0);
              if (mode === "daily") setSave({ ...save, daily: { date, marks: blank } });
              else setSave({ ...save, practice: { seed, marks: blank } });
              fx("tap");
            }}
          >
            비우기
          </button>
        </div>
        <div className="overflow-x-auto">
          <div
            className="inline-grid gap-1 touch-none"
            style={{ gridTemplateColumns: "68px repeat(8, 32px)" }}
            onPointerMove={(event) => dragOverCell(event.clientX, event.clientY)}
          >
            <span />
            {puzzle.colClues.map((clue, index) => (
              <span
                key={index}
                className="flex flex-col items-center justify-end pb-1 text-center text-[10px] leading-3 font-bold"
                style={{ opacity: colDone[index] ? 0.38 : 1, textDecoration: colDone[index] ? "line-through" : undefined }}
              >
                {clue.map((n, i) => (
                  <span key={i}>{n}</span>
                ))}
              </span>
            ))}
            {puzzle.grid.map((row, r) => (
              <div key={r} className="contents">
                <span
                  className="flex items-center justify-end pr-1 text-right text-[11px] font-bold"
                  style={{ opacity: rowDone[r] ? 0.38 : 1, textDecoration: rowDone[r] ? "line-through" : undefined }}
                >
                  {puzzle.rowClues[r].join(" ")}
                </span>
                {row.map((_, c) => {
                  const idx = r * 8 + c;
                  const mark = marks[idx];
                  const guideClass = `${r === 3 ? "nono-mid-r" : ""} ${c === 3 ? "nono-mid-c" : ""}`;
                  return (
                    <button
                      key={c}
                      type="button"
                      data-nono-idx={idx}
                      className={`cell-btn min-h-0 h-8 w-8 ${guideClass}`}
                      style={{ background: mark === 1 ? INK : SOFT, color: mark === 1 ? LCD : INK }}
                      disabled={paused}
                      onPointerDown={(event) => {
                        event.preventDefault();
                        startCell(idx);
                      }}
                    >
                      {mark === 2 ? "×" : ""}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        {won ? <p className="panel p-3 text-center font-black text-ember">그림이 완성됐어요!</p> : null}
        {mode === "practice" ? (
          <button
            type="button"
            className="film-btn ghost"
            disabled={paused}
            onClick={() => setSave({ ...save, practice: { seed: (Math.random() * 1e9) >>> 0, marks: Array(64).fill(0) } })}
          >
            새 연습
          </button>
        ) : null}
      </section>
    </div>
  );
}
