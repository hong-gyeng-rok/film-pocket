"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { fx } from "@/lib/feedback";
import { hashString, localDateKey, mulberry32 } from "@/lib/rng";
import { writeBlob } from "@/lib/storage";
import { useLatest } from "@/lib/use-latest";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";
import { WORDS, WORD_SET, scoreGuess } from "@/lib/words";

type Status = "play" | "won" | "lost";
type WordSave = { answer: string; guesses: string[]; status: Status };
type Save = {
  daily?: WordSave & { date: string };
  practice?: WordSave;
  solved?: string;
  streak?: number;
};

type LegacyPuzzlesSave = {
  wordle?: WordSave & { date: string };
  practiceWord?: WordSave;
  solved?: { wordle?: string };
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

const EMPTY_SAVE: Save = {};

export function WordGame({ paused, onScore, onProgress }: GameProps) {
  const [mode, setMode] = useState<"daily" | "practice">("daily");
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState("");
  const [shakeTick, setShakeTick] = useState(0);
  const blobs = useSave().blobs;
  const save = useMemo<Save>(() => {
    const direct = blobs.word as Save | undefined;
    if (direct) return direct;
    const legacy = blobs.puzzles as LegacyPuzzlesSave | undefined;
    if (!legacy) return EMPTY_SAVE;
    return {
      daily: legacy.wordle,
      practice: legacy.practiceWord,
      solved: legacy.solved?.wordle,
    };
  }, [blobs.word, blobs.puzzles]);
  const setSave = useCallback((next: Save) => writeBlob("word", next), []);
  const scoreRef = useLatest(onScore);
  const progressRef = useLatest(onProgress);

  const date = localDateKey();
  const daily =
    save.daily?.date === date
      ? save.daily
      : { date, answer: todayWord(), guesses: [], status: "play" as Status };
  const practice = save.practice ?? {
    answer: randomWord(todayWord()),
    guesses: [],
    status: "play" as Status,
  };
  const game = mode === "daily" ? daily : practice;

  useEffect(() => {
    const solved = save.solved === date || (save.daily?.date === date && save.daily.status === "won");
    const label = solved
      ? "오늘 완료"
      : save.daily?.date === date && save.daily.status === "lost"
        ? "오늘 실패"
        : save.daily?.date === date && save.daily.guesses.length > 0
          ? `오늘 ${save.daily.guesses.length}/6`
          : "아직 없음";
    progressRef.current(label);
    scoreRef.current(solved ? 1 : 0);
  }, [save, date, progressRef, scoreRef]);

  const submit = useCallback(() => {
    if (paused || game.status !== "play") return;
    if (draft.length !== 5) {
      setNote("다섯 글자예요");
      setShakeTick((tick) => tick + 1);
      fx("hit");
      return;
    }
    const guess = draft.toLowerCase();
    if (!WORD_SET.has(guess)) {
      setNote("목록에 없는 단어예요");
      setShakeTick((tick) => tick + 1);
      fx("fail");
      return;
    }
    const guesses = [...game.guesses, guess];
    const status: Status = guess === game.answer ? "won" : guesses.length >= 6 ? "lost" : "play";
    if (mode === "daily") {
      const nextStreak = status === "won" ? (save.streak ?? 0) + 1 : status === "lost" ? 0 : save.streak ?? 0;
      setSave({
        ...save,
        daily: { date, answer: game.answer, guesses, status },
        solved: status === "won" ? date : save.solved,
        streak: nextStreak,
      });
    } else {
      setSave({
        ...save,
        practice: { answer: game.answer, guesses, status },
      });
    }
    setDraft("");
    setNote(status === "won" ? `${guesses.length}번 만에 맞혔어요!` : status === "lost" ? `정답은 ${game.answer.toUpperCase()}` : "");
    if (status === "won") fx("win");
    else if (status === "lost") fx("fail");
    else fx("tap");
  }, [paused, game, draft, mode, save, date, setSave]);

  const submitRef = useLatest(submit);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (paused || game.status !== "play") return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Enter") {
        event.preventDefault();
        submitRef.current();
      } else if (event.key === "Backspace") {
        event.preventDefault();
        setDraft((value) => value.slice(0, -1));
      } else if (/^[a-zA-Z]$/.test(event.key)) {
        const letter = event.key.toUpperCase();
        setDraft((value) => (value.length >= 5 ? value : value + letter));
        fx("tap");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [paused, game.status, submitRef]);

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
    <div className="scroll-pad">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={mode === "daily" ? "film-btn" : "film-btn ghost"}
          onClick={() => {
            setMode("daily");
            setDraft("");
            setNote("");
          }}
        >
          오늘
        </button>
        <button
          type="button"
          className={mode === "practice" ? "film-btn" : "film-btn ghost"}
          onClick={() => {
            setMode("practice");
            setDraft("");
            setNote("");
          }}
        >
          연습
        </button>
      </div>
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between text-xs font-bold text-dim">
          <span>{mode === "daily" ? "오늘은 모두가 같은 단어예요" : "연습은 마음대로 새로 뽑아요"}</span>
          <span>
            {mode === "daily" && (save.streak ?? 0) > 0 ? `연속 ${save.streak}회 · ` : ""}
            시도 {game.guesses.length}/6
          </span>
        </div>
        <div className="mx-auto grid w-full max-w-[320px] gap-1.5">
          {Array.from({ length: 6 }, (_, row) => {
            const active = row === game.guesses.length && game.status === "play";
            const guess = game.guesses[row] ?? (active ? draft.toLowerCase() : "");
            const marks = game.guesses[row] ? scoreGuess(game.guesses[row], game.answer) : [];
            return (
              <div
                key={active ? `${row}-${shakeTick}` : row}
                className={`grid grid-cols-5 gap-1.5 ${active && shakeTick > 0 ? "gb-shake" : ""}`}
              >
                {Array.from({ length: 5 }, (_, col) => {
                  const char = (guess[col] ?? "").toUpperCase();
                  const cursor = active && col === Math.min(4, draft.length);
                  return (
                    <div
                      key={col}
                      className={`tile ${marks[col] ?? "empty"} ${marks[col] ? "gb-pop" : ""}`}
                      style={
                        cursor
                          ? { boxShadow: "inset 0 0 0 3px var(--dmg-mid)" }
                          : active && char
                            ? { boxShadow: "inset 0 0 0 2px var(--dmg-ink)" }
                            : undefined
                      }
                    >
                      {char}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        {note ? <p className="text-center text-sm font-bold text-ember">{note}</p> : null}
        {game.status !== "play" ? (
          <div className="panel flex items-center justify-between gap-2 p-3">
            <div>
              <p className="text-xs font-bold text-dim">{game.status === "won" ? "성공" : "다음 기회에"}</p>
              <p className="text-lg font-black">정답 {game.answer.toUpperCase()}</p>
            </div>
            {mode === "daily" ? (
              <button
                type="button"
                className="film-btn ghost"
                onClick={() => {
                  setMode("practice");
                  setDraft("");
                  setNote("");
                }}
              >
                연습하기
              </button>
            ) : (
              <button
                type="button"
                className="film-btn"
                onClick={() => {
                  setSave({ ...save, practice: { answer: randomWord(game.answer), guesses: [], status: "play" } });
                  setDraft("");
                  setNote("");
                }}
              >
                새 단어
              </button>
            )}
          </div>
        ) : null}
        <div className="grid gap-1.5">
          {KEYS.map((row) => (
            <div key={row} className="flex justify-center gap-1">
              {row.split("").map((letter) => (
                <button
                  key={letter}
                  type="button"
                  className={`keycap flex-1 max-w-[36px] text-sm ${tones.get(letter) ?? ""}`}
                  disabled={paused || game.status !== "play"}
                  onClick={() => {
                    setDraft((value) => (value.length >= 5 ? value : value + letter));
                    fx("tap");
                  }}
                >
                  {letter}
                </button>
              ))}
            </div>
          ))}
          <div className="flex justify-center gap-2">
            <button
              type="button"
              className="keycap px-4"
              disabled={paused || game.status !== "play"}
              onClick={() => {
                setDraft((value) => value.slice(0, -1));
                fx("tap");
              }}
            >
              지움
            </button>
            <button type="button" className="film-btn px-6" disabled={paused || game.status !== "play"} onClick={submit}>
              입력
            </button>
          </div>
        </div>
        {mode === "practice" && game.status === "play" ? (
          <button
            type="button"
            className="film-btn ghost"
            disabled={paused}
            onClick={() => {
              setSave({ ...save, practice: { answer: randomWord(game.answer), guesses: [], status: "play" } });
              setDraft("");
              setNote("");
            }}
          >
            새 연습
          </button>
        ) : null}
      </section>
    </div>
  );
}
