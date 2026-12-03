"use client";

import { useEffect, useMemo, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { fx } from "@/lib/feedback";
import { createNonogram } from "@/lib/nonogram";
import { INK, LCD, MID, SOFT } from "@/lib/dmg";
import { hashString, localDateKey, mulberry32 } from "@/lib/rng";
import { createSudoku } from "@/lib/sudoku";
import { writeBlob } from "@/lib/storage";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";
import { WORDS, WORD_SET, scoreGuess } from "@/lib/words";

type Status = "play" | "won" | "lost";
type WordSave = { answer: string; guesses: string[]; status: Status };
type Save = {
  wordle?: WordSave & { date: string };
  practiceWord?: WordSave;
  sudoku?: { date: string; entries: number[] };
  sudokuPractice?: { seed: number; entries: number[] };
  nonogram?: { date: string; marks: number[] };
  nonogramPractice?: { seed: number; marks: number[] };
  solved: { wordle: string; sudoku: string; nonogram: string };
};

const KEYS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

function todayWord() {
  return WORDS[hashString(`word-${localDateKey()}`) % WORDS.length];
}

function randomWord(avoid: string) {
  const rnd = mulberry32((Math.random() * 1e9) >>> 0);
  let word = WORDS[Math.floor(rnd() * WORDS.length)];
  if (word === avoid) word = WORDS[(WORDS.indexOf(word) + 1) % WORDS.length];
  return word;
}

const EMPTY_PUZZLES: Save = { solved: { wordle: "", sudoku: "", nonogram: "" } };

export function PuzzlesGame({ onScore, onProgress }: GameProps) {
  const [tab, setTab] = useState<"word" | "sudoku" | "nonogram">("word");
  const [mode, setMode] = useState<"daily" | "practice">("daily");
  const save = (useSave().blobs.puzzles as Save | undefined) ?? EMPTY_PUZZLES;
  const setSave = (next: Save) => writeBlob("puzzles", next);
  const scoreRef = useLatest(onScore);
  const progressRef = useLatest(onProgress);

  useEffect(() => {
    const date = localDateKey();
    const count = ["wordle", "sudoku", "nonogram"].filter((key) => save.solved[key as keyof Save["solved"]] === date).length;
    progressRef.current(`오늘 ${count}/3`);
    scoreRef.current(count);
  }, [save, progressRef, scoreRef]);

  return (
    <div className="scroll-pad">
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ["word", "단어"],
            ["sudoku", "스도쿠"],
            ["nonogram", "노노그램"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" className={tab === id ? "film-btn" : "film-btn ghost"} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={mode === "daily" ? "film-btn" : "film-btn ghost"} onClick={() => setMode("daily")}>
          오늘
        </button>
        <button type="button" className={mode === "practice" ? "film-btn" : "film-btn ghost"} onClick={() => setMode("practice")}>
          연습
        </button>
      </div>
      {tab === "word" ? <Wordle save={save} setSave={setSave} mode={mode} /> : null}
      {tab === "sudoku" ? <Sudoku save={save} setSave={setSave} mode={mode} /> : null}
      {tab === "nonogram" ? <Nonogram save={save} setSave={setSave} mode={mode} /> : null}
    </div>
  );
}

function Wordle({ save, setSave, mode }: { save: Save; setSave: (save: Save) => void; mode: "daily" | "practice" }) {
  const date = localDateKey();
  const daily = save.wordle?.date === date ? save.wordle : { date, answer: todayWord(), guesses: [], status: "play" as Status };
  const practice = save.practiceWord ?? { answer: randomWord(todayWord()), guesses: [], status: "play" as Status };
  const game = mode === "daily" ? daily : practice;
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState("");

  const commit = (next: WordSave & { date?: string }) => {
    if (mode === "daily") setSave({ ...save, wordle: { date, answer: next.answer, guesses: next.guesses, status: next.status } });
    else setSave({ ...save, practiceWord: { answer: next.answer, guesses: next.guesses, status: next.status } });
  };

  const submit = () => {
    if (game.status !== "play") return;
    if (draft.length !== 5) {
      setNote("다섯 글자예요");
      return;
    }
    const guess = draft.toLowerCase();
    if (!WORD_SET.has(guess)) {
      setNote("목록에 없는 단어예요");
      fx("fail");
      return;
    }
    const guesses = [...game.guesses, guess];
    const status: Status = guess === game.answer ? "won" : guesses.length >= 6 ? "lost" : "play";
    commit({ ...game, guesses, status });
    setDraft("");
    setNote(status === "won" ? "맞았어요" : status === "lost" ? `정답은 ${game.answer}` : "");
    if (status === "won") {
      fx("win");
      if (mode === "daily") setSave({
        ...save,
        wordle: { date, answer: game.answer, guesses, status },
        solved: { ...save.solved, wordle: date },
      });
    } else if (status === "lost") fx("fail");
    else fx("tap");
  };

  const tones = new Map<string, "good" | "near" | "miss">();
  for (const guess of game.guesses) {
    scoreGuess(guess, game.answer).forEach((tone, index) => {
      const letter = guess[index].toUpperCase();
      const prev = tones.get(letter);
      if (prev === "good") return;
      if (tone === "good" || !prev || (tone === "near" && prev === "miss")) tones.set(letter, tone);
    });
  }

  return (
    <section className="flex flex-col gap-3">
      <p className="text-sm text-dim">{mode === "daily" ? "오늘은 모두가 같은 단어예요." : "연습은 마음대로 새로 뽑아요."}</p>
      <div className="mx-auto grid w-full max-w-[320px] gap-1.5">
        {Array.from({ length: 6 }, (_, row) => {
          const guess = game.guesses[row] ?? (row === game.guesses.length ? draft.toLowerCase() : "");
          const marks = game.guesses[row] ? scoreGuess(game.guesses[row], game.answer) : [];
          return (
            <div key={row} className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: 5 }, (_, col) => (
                <div key={col} className={`tile ${marks[col] ?? "empty"}`}>
                  {(guess[col] ?? "").toUpperCase()}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      {note ? <p className="text-center text-sm text-ember">{note}</p> : null}
      {game.status !== "play" ? <p className="text-center font-bold">정답 {game.answer.toUpperCase()}</p> : null}
      <div className="grid gap-1.5">
        {KEYS.map((row) => (
          <div key={row} className="flex justify-center gap-1">
            {row.split("").map((letter) => (
              <button
                key={letter}
                type="button"
                className={`keycap ${tones.get(letter) ?? ""}`}
                onClick={() => setDraft((value) => (value.length >= 5 ? value : value + letter))}
              >
                {letter}
              </button>
            ))}
          </div>
        ))}
        <div className="flex justify-center gap-1">
          <button type="button" className="keycap px-3" onClick={() => setDraft((value) => value.slice(0, -1))}>
            지움
          </button>
          <button type="button" className="film-btn" onClick={submit}>
            입력
          </button>
        </div>
      </div>
      {mode === "practice" ? (
        <button
          type="button"
          className="film-btn ghost"
          onClick={() => {
            setSave({ ...save, practiceWord: { answer: randomWord(todayWord()), guesses: [], status: "play" } });
            setDraft("");
            setNote("");
          }}
        >
          새 연습
        </button>
      ) : null}
    </section>
  );
}

function Sudoku({ save, setSave, mode }: { save: Save; setSave: (save: Save) => void; mode: "daily" | "practice" }) {
  const date = localDateKey();
  const dailySeed = hashString(`sudoku-${date}`);
  const [practiceSeed, setPracticeSeed] = useState(() => (Math.random() * 1e9) >>> 0);
  const seed = mode === "daily" ? dailySeed : save.sudokuPractice?.seed ?? practiceSeed;
  const [pack, setPack] = useState<{ seed: number; board: { puzzle: number[]; solution: number[] } } | null>(null);
  const [picked, setPicked] = useState(0);
  const puzzle = pack?.seed === seed ? pack.board : null;

  useEffect(() => {
    const id = window.setTimeout(() => setPack({ seed, board: createSudoku(seed) }), 30);
    return () => window.clearTimeout(id);
  }, [seed]);

  const entries = useMemo(() => {
    if (mode === "daily") return save.sudoku?.date === date ? save.sudoku.entries : Array(81).fill(0);
    if (save.sudokuPractice?.seed === seed) return save.sudokuPractice.entries;
    return Array(81).fill(0);
  }, [save, mode, date, seed]);

  const write = (nextEntries: number[], solved = false) => {
    if (mode === "daily") {
      setSave({
        ...save,
        sudoku: { date, entries: nextEntries },
        solved: solved ? { ...save.solved, sudoku: date } : save.solved,
      });
    } else {
      setSave({ ...save, sudokuPractice: { seed, entries: nextEntries } });
    }
  };

  if (!puzzle) return <p className="text-center text-dim">오늘 판을 깎는 중</p>;

  const complete = puzzle.solution.every((value, index) => puzzle.puzzle[index] === value || entries[index] === value);
  const put = (value: number) => {
    if (puzzle.puzzle[picked]) return;
    const next = entries.slice();
    next[picked] = value;
    const won = puzzle.solution.every((answer, index) => puzzle.puzzle[index] === answer || next[index] === answer);
    write(next, won && mode === "daily");
    fx(won ? "win" : "tap");
  };

  return (
    <section className="flex flex-col gap-3">
      <div className="mx-auto grid w-full max-w-[420px] grid-cols-9">
        {puzzle.solution.map((_, index) => {
          const given = puzzle.puzzle[index];
          const value = given || entries[index];
          const conflict = value !== 0 && !given && conflicts(puzzle.puzzle, entries, index);
          return (
            <button
              key={index}
              type="button"
              className={`cell-btn aspect-square text-sm ${conflict ? "gb-blink" : ""}`}
              style={{
                background: index === picked ? INK : given ? SOFT : LCD,
                color: index === picked ? LCD : conflict ? MID : INK,
                borderRightWidth: index % 3 === 2 ? 2 : 1,
                borderBottomWidth: Math.floor(index / 9) % 3 === 2 ? 2 : 1,
              }}
              onClick={() => setPicked(index)}
            >
              {value || ""}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: 9 }, (_, index) => (
          <button key={index} type="button" className="keycap" onClick={() => put(index + 1)}>
            {index + 1}
          </button>
        ))}
        <button type="button" className="keycap" onClick={() => put(0)}>
          지움
        </button>
      </div>
      {complete ? <p className="text-center font-bold text-ember">칸이 다 맞았어요</p> : null}
      {mode === "practice" ? (
        <button
          type="button"
          className="film-btn ghost"
          onClick={() => {
            const next = (Math.random() * 1e9) >>> 0;
            setPracticeSeed(next);
            setSave({ ...save, sudokuPractice: { seed: next, entries: Array(81).fill(0) } });
          }}
        >
          새 연습
        </button>
      ) : null}
    </section>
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

function Nonogram({ save, setSave, mode }: { save: Save; setSave: (save: Save) => void; mode: "daily" | "practice" }) {
  const date = localDateKey();
  const dailySeed = hashString(`nonogram-${date}`);
  const seed = mode === "daily" ? dailySeed : save.nonogramPractice?.seed ?? dailySeed + 17;
  const puzzle = useMemo(() => createNonogram(seed), [seed]);
  const [tool, setTool] = useState<1 | 2>(1);
  const marks =
    mode === "daily"
      ? save.nonogram?.date === date
        ? save.nonogram.marks
        : Array(64).fill(0)
      : save.nonogramPractice?.seed === seed
        ? save.nonogramPractice.marks
        : Array(64).fill(0);

  const won = puzzle.grid.every((row, r) => row.every((cell, c) => (cell ? marks[r * 8 + c] === 1 : marks[r * 8 + c] !== 1)));

  const paint = (index: number) => {
    const next = marks.slice();
    next[index] = marks[index] === tool ? 0 : tool;
    const solved = puzzle.grid.every((row, r) => row.every((cell, c) => (cell ? next[r * 8 + c] === 1 : next[r * 8 + c] !== 1)));
    if (mode === "daily") {
      setSave({
        ...save,
        nonogram: { date, marks: next },
        solved: solved ? { ...save.solved, nonogram: date } : save.solved,
      });
    } else setSave({ ...save, nonogramPractice: { seed, marks: next } });
    if (solved) fx("win");
  };

  return (
    <section className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={tool === 1 ? "film-btn" : "film-btn ghost"} onClick={() => setTool(1)}>
          칠하기
        </button>
        <button type="button" className={tool === 2 ? "film-btn" : "film-btn ghost"} onClick={() => setTool(2)}>
          가리기
        </button>
      </div>
      <div className="overflow-x-auto">
        <div className="inline-grid gap-1" style={{ gridTemplateColumns: "72px repeat(8, 32px)" }}>
          <span />
          {puzzle.colClues.map((clue, index) => (
            <span key={index} className="text-center text-[10px] leading-3 font-bold text-dim">
              {clue.join("\n")}
            </span>
          ))}
          {puzzle.grid.map((row, r) => (
            <div key={r} className="contents">
              <span className="pr-1 text-right text-[11px] font-bold text-dim">{puzzle.rowClues[r].join(" ")}</span>
              {row.map((_, c) => {
                const mark = marks[r * 8 + c];
                return (
                  <button
                    key={c}
                    type="button"
                    className="cell-btn h-8 w-8"
                    style={{ background: mark === 1 ? INK : SOFT, color: mark === 1 ? LCD : INK }}
                    onClick={() => paint(r * 8 + c)}
                  >
                    {mark === 2 ? "×" : ""}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      {won ? <p className="text-center font-bold text-ember">그림이 맞아요</p> : null}
      {mode === "practice" ? (
        <button
          type="button"
          className="film-btn ghost"
          onClick={() => setSave({ ...save, nonogramPractice: { seed: (Math.random() * 1e9) >>> 0, marks: Array(64).fill(0) } })}
        >
          새 연습
        </button>
      ) : null}
    </section>
  );
}
