"use client";

import { useRef, useEffect, useMemo, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { fx } from "@/lib/feedback";
import { idbDelete, idbGet, idbSet, thumbFromFile } from "@/lib/idb";
import { hashString, localDateKey, mulberry32, shuffle } from "@/lib/rng";
import { readBlob, writeBlob } from "@/lib/storage";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

const PROMPTS = [
  "빨간 것", "하늘", "그림자", "동그란 것", "글자", "식물",
  "음식", "신발", "창문", "손", "노란 것", "물",
  "계단", "빛", "무늬", "간판", "컵", "구름",
  "파란색", "의자", "문", "바닥", "무늬 천", "반사",
];

const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

type Save = { date: string; prompts: string[]; celebrated: string[] };

function dailyPrompts(date: string) {
  return shuffle(PROMPTS, mulberry32(hashString(`bingo-${date}`))).slice(0, 9);
}

export function BingoGame({ onScore, onProgress }: GameProps) {
  const date = localDateKey();
  const stored = useSave().blobs.bingo as Save | undefined;
  const save = stored?.date === date ? stored : null;
  const [photos, setPhotos] = useState<(string | null)[]>(Array(9).fill(null));
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const urls = useRef<string[]>([]);
  const scoreRef = useLatest(onScore);
  const progressRef = useLatest(onProgress);
  const prompts = useMemo(() => save?.prompts ?? dailyPrompts(date), [save, date]);

  useEffect(() => {
    const current = readBlob<Save>("bingo");
    if (current?.date !== date) {
      writeBlob("bingo", { date, prompts: dailyPrompts(date), celebrated: [] });
    }
    let cancel = false;
    void (async () => {
      const nextPhotos: (string | null)[] = Array(9).fill(null);
      for (let i = 0; i < 9; i += 1) {
        try {
          const blob = await idbGet(`${date}:${i}`);
          if (blob) {
            const url = URL.createObjectURL(blob);
            urls.current.push(url);
            nextPhotos[i] = url;
          }
        } catch {
          if (!cancel) setError("저장된 사진을 열지 못했어요");
        }
      }
      if (!cancel) setPhotos(nextPhotos);
    })();
    return () => {
      cancel = true;
      for (const url of urls.current) URL.revokeObjectURL(url);
      urls.current = [];
    };
  }, [date]);

  const completedLines = useMemo(
    () => LINES.filter((line) => line.every((cell) => photos[cell])),
    [photos],
  );
  const bingoCells = useMemo(() => new Set(completedLines.flat()), [completedLines]);
  const filledCount = photos.filter(Boolean).length;

  useEffect(() => {
    progressRef.current(completedLines.length > 0 ? `${completedLines.length}빙고 · ${filledCount}/9` : `오늘 ${filledCount}/9`);
    scoreRef.current(filledCount);
  }, [filledCount, completedLines.length, progressRef, scoreRef]);

  const onFile = async (index: number, file: File | undefined) => {
    if (!file || !save) return;
    setError("");
    try {
      const blob = await thumbFromFile(file);
      await idbSet(`${date}:${index}`, blob);
      const url = URL.createObjectURL(blob);
      urls.current.push(url);
      const next = photos.map((item, i) => (i === index ? url : item));
      setPhotos(next);
      const filled = next.filter(Boolean).length;
      const done = LINES.filter((line) => line.every((cell) => next[cell]));
      const fresh = done.map((line) => line.join("-")).filter((id) => !save.celebrated.includes(id));
      if (fresh.length) {
        writeBlob("bingo", { ...save, celebrated: [...save.celebrated, ...fresh] });
        setToast(filled === 9 ? "오늘의 필름을 다 채웠어요!" : `${done.length}줄 빙고!`);
        fx("win");
      } else {
        setToast("");
        fx("score");
      }
    } catch {
      setError("이 사진은 담지 못했어요. 다른 걸로 다시 찍어 주세요.");
    }
  };

  const clearCell = async (index: number) => {
    try {
      await idbDelete(`${date}:${index}`);
      setPhotos((prev) => prev.map((item, i) => (i === index ? null : item)));
      fx("tap");
    } catch {
      setError("사진을 비우지 못했어요");
    }
  };

  if (!save) return <p className="grid h-full place-items-center text-dim">오늘의 칸을 고르는 중</p>;

  return (
    <div className="scroll-pad">
      <div className="flex items-center justify-between text-xs font-bold">
        <span>채운 칸 {filledCount}/9</span>
        <span>완성 빙고 {completedLines.length}줄</span>
      </div>
      <div className="gb-bar">
        <span style={{ width: `${(filledCount / 9) * 100}%` }} />
      </div>
      {toast ? <p className="bingo-pop panel p-2 text-center text-lg font-black text-ember">{toast}</p> : null}
      {error ? <p className="text-center text-sm text-accent">{error}</p> : null}
      <div className="grid grid-cols-3 gap-2">
        {prompts.map((prompt, index) => {
          const inBingo = bingoCells.has(index);
          return (
            <div
              key={`${prompt}-${index}`}
              className="panel relative aspect-square overflow-hidden"
              style={inBingo ? { boxShadow: "inset 0 0 0 3px var(--dmg-ink), 3px 3px 0 var(--dmg-ink)" } : undefined}
            >
              <label className="relative grid h-full w-full cursor-pointer place-items-center p-2 text-center">
                {photos[index] ? (
                  // Blob thumbnails live in IndexedDB, not on a remote host.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photos[index] ?? ""} alt="" className="absolute inset-0 h-full w-full object-cover" />
                ) : null}
                <span
                  className="relative px-1.5 py-0.5 text-xs font-black"
                  style={
                    photos[index]
                      ? { background: "var(--dmg-ink)", color: "var(--dmg-lcd)" }
                      : undefined
                  }
                >
                  {prompt}
                </span>
                <input
                  className="sr-only"
                  type="file"
                  accept="image/*"
                  capture="environment"
                  aria-label={`${prompt} 사진 고르기`}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    void onFile(index, file);
                    event.target.value = "";
                  }}
                />
              </label>
              {photos[index] ? (
                <button
                  type="button"
                  aria-label={`${prompt} 사진 지우기`}
                  className="absolute top-1 right-1 z-10 grid h-6 w-6 place-items-center border-2 border-accent text-xs font-black"
                  style={{ background: "var(--dmg-lcd)", color: "var(--dmg-ink)" }}
                  onClick={() => void clearCell(index)}
                >
                  ×
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-dim">칸을 누르면 사진을 찍거나 바꿀 수 있어요. 사진은 이 기기에만 남고 내일 새 판이 나와요.</p>
    </div>
  );
}
