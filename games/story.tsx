"use client";

import { useEffect, useState } from "react";
import { useLatest } from "@/lib/use-latest";
import { fx } from "@/lib/feedback";
import { readBlob, writeBlob } from "@/lib/storage";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";
import { STORY, findNode, type Choice } from "@/games/story-data";

type Save = { nodeId: string; flags: string[]; endings: string[] };

const EMPTY_STORY: Save = { nodeId: "alley", flags: [], endings: [] };

const FLAG_LABELS: Record<string, string> = {
  key: "편의점 열쇠",
  note: "카운터 노트",
};

const ALL_ENDINGS = STORY.filter((item): item is typeof item & { ending: NonNullable<typeof item.ending> } => Boolean(item.ending)).map(
  (item) => item.ending,
);

export function StoryGame({ paused, onScore, onProgress }: GameProps) {
  const [showDex, setShowDex] = useState(false);
  const stored = useSave().blobs.story as Save | undefined;
  const save = stored?.nodeId ? stored : EMPTY_STORY;
  const scoreRef = useLatest(onScore);
  const progressRef = useLatest(onProgress);

  useEffect(() => {
    if (readBlob<Save>("story")?.nodeId) return;
    writeBlob("story", EMPTY_STORY);
  }, []);

  useEffect(() => {
    const node = findNode(save.nodeId);
    if (node.ending) progressRef.current(`엔딩 ${save.endings.length}/${ALL_ENDINGS.length}`);
    else progressRef.current(save.nodeId === "alley" && save.flags.length === 0 ? "아직 없음" : "진행 중");
    if (save.endings.length) scoreRef.current(save.endings.length);
  }, [save, progressRef, scoreRef]);

  const node = findNode(save.nodeId);
  const choices = (node.choices ?? []).filter((choice) => {
    if (choice.if && !save.flags.includes(choice.if)) return false;
    if (choice.unless && save.flags.includes(choice.unless)) return false;
    return true;
  });

  const choose = (choice: Choice) => {
    if (paused) return;
    const flags = choice.set && !save.flags.includes(choice.set) ? [...save.flags, choice.set] : save.flags;
    const next = findNode(choice.to);
    let endings = save.endings;
    if (next.ending && !endings.includes(next.ending.id)) {
      endings = [...endings, next.ending.id];
      fx("win");
    } else fx("tap");
    writeBlob("story", { nodeId: choice.to, flags, endings });
  };

  return (
    <div className="scroll-pad">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold tracking-[0.18em] text-accent">붉은 암실</p>
        <button
          type="button"
          className="film-btn ghost min-h-[36px] px-2.5 text-xs"
          aria-expanded={showDex}
          onClick={() => setShowDex((open) => !open)}
        >
          엔딩 도감 {save.endings.length}/{ALL_ENDINGS.length}
        </button>
      </div>

      {save.flags.length > 0 && !node.ending ? (
        <div className="flex flex-wrap gap-1.5" aria-label="얻은 단서">
          {save.flags.map((flag) => (
            <span key={flag} className="panel px-2 py-1 text-[11px] font-bold">
              단서 · {FLAG_LABELS[flag] ?? flag}
            </span>
          ))}
        </div>
      ) : null}

      {showDex ? (
        <section className="panel p-3" aria-label="엔딩 목록">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-black">수집한 밤의 기록</p>
            <p className="text-xs font-bold text-dim">{Math.round((save.endings.length / ALL_ENDINGS.length) * 100)}%</p>
          </div>
          <div className="gb-bar mb-3">
            <span style={{ width: `${(save.endings.length / ALL_ENDINGS.length) * 100}%` }} />
          </div>
          <ul className="grid grid-cols-2 gap-1.5 text-xs">
            {ALL_ENDINGS.map((ending, idx) => {
              const found = save.endings.includes(ending.id);
              return (
                <li
                  key={ending.id}
                  className="border-2 border-accent p-1.5"
                  style={{ opacity: found ? 1 : 0.55 }}
                >
                  <p className="font-black">
                    {String(idx + 1).padStart(2, "0")}. {found ? ending.title : "???"}
                  </p>
                  <p className="text-[10px] text-dim">{found ? ending.tone : "미발견"}</p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {node.ending ? (
        <div className="panel gb-pop p-4">
          <p className="text-xs font-bold text-ember">{node.ending.tone}</p>
          <h2 className="mt-1 text-2xl font-black">{node.ending.title}</h2>
        </div>
      ) : null}

      <article key={node.id} className="panel p-4">
        <p className="text-[17px] leading-8">{node.text}</p>
      </article>

      <div className="flex flex-col gap-2">
        {choices.map((choice) => (
          <button key={choice.label} type="button" className="choice" disabled={paused} onClick={() => choose(choice)}>
            <span>{choice.label}</span>
            <span aria-hidden>›</span>
          </button>
        ))}
      </div>

      {node.ending ? (
        <button
          type="button"
          className="film-btn"
          disabled={paused}
          onClick={() => {
            fx("tap");
            writeBlob("story", { nodeId: "alley", flags: [], endings: save.endings });
          }}
        >
          다른 밤을 연다
        </button>
      ) : null}
      <p className="text-xs text-dim">모은 엔딩 {save.endings.length}/{ALL_ENDINGS.length}. 다시 버튼은 이야기를 처음으로 되감아요.</p>
    </div>
  );
}
