"use client";

import { useEffect } from "react";
import { useLatest } from "@/lib/use-latest";
import { fx } from "@/lib/feedback";
import { readBlob, writeBlob } from "@/lib/storage";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";
import { findNode, type Choice } from "@/games/story-data";

type Save = { nodeId: string; flags: string[]; endings: string[] };

const EMPTY_STORY: Save = { nodeId: "alley", flags: [], endings: [] };

export function StoryGame({ paused, onScore, onProgress }: GameProps) {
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
    if (node.ending) progressRef.current(`엔딩 ${save.endings.length}/10`);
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
      <p className="text-xs font-bold tracking-[0.18em] text-accent">붉은 암실</p>
      {node.ending ? (
        <div className="panel p-4">
          <p className="text-xs font-bold text-ember">{node.ending.tone}</p>
          <h2 className="mt-1 text-2xl font-black">{node.ending.title}</h2>
        </div>
      ) : null}
      <p className="text-[17px] leading-8">{node.text}</p>
      <div className="flex flex-col gap-2">
        {choices.map((choice) => (
          <button key={choice.label} type="button" className="choice" onClick={() => choose(choice)}>
            <span>{choice.label}</span>
            <span aria-hidden>›</span>
          </button>
        ))}
      </div>
      {node.ending ? (
        <button
          type="button"
          className="film-btn"
          onClick={() => writeBlob("story", { nodeId: "alley", flags: [], endings: save.endings })}
        >
          다른 밤을 연다
        </button>
      ) : null}
      <p className="text-xs text-dim">모은 엔딩 {save.endings.length}/10. 다시 버튼은 이야기를 처음으로 되감아요.</p>
    </div>
  );
}
