"use client";

import { useEffect, useRef, useState } from "react";
import { PlayControlSlot } from "@/components/play-controls";
import { useLatest } from "@/lib/use-latest";
import { fx } from "@/lib/feedback";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

type Phase = "idle" | "wait" | "go" | "early" | "result";

export function ReactionGame({ paused, onScore, onRestart }: GameProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [ms, setMs] = useState<number | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const best = useSave().scores.reaction;
  const start = useRef(0);
  const timer = useRef<number | null>(null);
  const scoreRef = useLatest(onScore);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const clearTimer = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };

  const arm = () => {
    if (paused) return;
    clearTimer();
    setPhase("wait");
    setMs(null);
    const delay = 1100 + Math.random() * 2400;
    timer.current = window.setTimeout(() => {
      start.current = performance.now();
      setPhase("go");
    }, delay);
  };

  const tap = () => {
    if (paused) return;
    if (phase === "idle" || phase === "result" || phase === "early") {
      arm();
      return;
    }
    if (phase === "wait") {
      clearTimer();
      setPhase("early");
      fx("fail");
      return;
    }
    if (phase === "go") {
      const value = Math.round(performance.now() - start.current);
      setMs(value);
      setHistory((items) => [value, ...items].slice(0, 5));
      setPhase("result");
      scoreRef.current(value);
      fx(value < 250 ? "win" : "score");
    }
  };

  const label =
    phase === "idle" ? "탭해서 준비" :
    phase === "wait" ? "기다리세요" :
    phase === "go" ? "지금!" :
    phase === "early" ? "너무 빨라요" :
    `${ms}ms`;

  const tone =
    phase === "go" ? "bg-accent text-film gb-blink" :
    phase === "early" ? "bg-ember text-film" :
    phase === "wait" ? "bg-panel text-cream" :
    "bg-film text-cream";

  return (
    <div className="play-frame">
      <div className="play-board p-3" data-play>
      <button
        type="button"
        className={`flex h-full w-full flex-col items-center justify-center border-4 border-accent ${tone}`}
        onPointerDown={tap}
      >
        <span className="text-4xl font-black">{label}</span>
        <span className="mt-3 text-sm opacity-80">
          {best ? `최고 ${Math.round(best)}ms` : "화면이 깜빡이면 바로 누르세요"}
        </span>
        {history.length ? (
          <span className="mt-6 text-xs opacity-70">{history.map((item) => `${item}ms`).join("  ")}</span>
        ) : null}
      </button>
      </div>
      <PlayControlSlot>
        <button type="button" className="film-btn ghost w-full" onClick={onRestart}>
          기록 유지
        </button>
      </PlayControlSlot>
    </div>
  );
}
