"use client";

import { useEffect, useState } from "react";
import { fx } from "@/lib/feedback";
import {
  ankanKinds,
  callAnkan,
  callChi,
  callKan,
  callPon,
  callRon,
  callTsumo,
  canRiichi,
  canTsumo,
  createMatch,
  discardTile,
  doraKinds,
  hint,
  indicators,
  nextHand,
  passCall,
  playerTiles,
  roundLabel,
  stepAI,
  type Difficulty,
  type Length,
  type MahjongState,
} from "@/lib/mahjong/game";
import { YAKU_HELP, kindOf, tileName } from "@/lib/mahjong/rules";
import { nowMs } from "@/lib/rng";
import { writeBlob } from "@/lib/storage";
import { useLatest } from "@/lib/use-latest";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

function isMatch(value: unknown): value is MahjongState {
  return Boolean(value && typeof value === "object" && (value as MahjongState).v === 1 && Array.isArray((value as MahjongState).seats));
}

export function MahjongGame({ paused, onScore, onProgress }: GameProps) {
  const save = useSave();
  const match = isMatch(save.blobs.mahjong) ? save.blobs.mahjong : null;
  const scoreRef = useLatest(onScore);
  const progressRef = useLatest(onProgress);
  const [invited, setInvited] = useState(3);
  const [length, setLength] = useState<Length>("tonpuu");
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [help, setHelp] = useState(false);
  const [riichi, setRiichi] = useState(false);

  useEffect(() => {
    if (!match) return;
    scoreRef.current(match.seats[0].points);
    progressRef.current(`${match.seats[0].points.toLocaleString("ko-KR")}점`);
  }, [match, scoreRef, progressRef]);

  useEffect(() => {
    if (!match || paused || match.phase !== "discard" || match.seats[match.turn].human) return;
    const timer = window.setTimeout(() => {
      const next = stepAI(match);
      if (next === match) return;
      writeBlob("mahjong", next);
      fx(next.phase === "win" ? "win" : "tap");
    }, 560);
    return () => window.clearTimeout(timer);
  }, [match, paused]);

  if (!match) {
    return (
      <div className="scroll-pad">
        <p className="text-xs font-bold tracking-[0.14em]">리치 마작</p>
        <h2 className="text-2xl font-black">자리에 앉기</h2>
        <p className="text-sm">
          일본 리치는 네 사람이 기준입니다. 상대를 한두 명만 골라도 빈자리는 같은 난이도의 AI가 채웁니다.
          셋을 빼면 산마가 되어 역과 점수 자체가 달라져서, 여기서는 항상 네 자리를 유지해요.
        </p>
        <div className="flex gap-2">
          {[1, 2, 3].map((count) => (
            <button key={count} type="button" className={invited === count ? "film-btn" : "film-btn ghost"} onClick={() => setInvited(count)}>
              상대 {count}
            </button>
          ))}
        </div>
        <p className="text-xs text-dim">{invited === 3 ? "네 자리 그대로" : `직접 ${invited}명, 보충 ${3 - invited}명`}</p>
        <div className="flex gap-2">
          <button type="button" className={length === "tonpuu" ? "film-btn" : "film-btn ghost"} onClick={() => setLength("tonpuu")}>동풍전</button>
          <button type="button" className={length === "hanchan" ? "film-btn" : "film-btn ghost"} onClick={() => setLength("hanchan")}>반장전</button>
        </div>
        <div className="flex gap-2">
          <button type="button" className={difficulty === "easy" ? "film-btn" : "film-btn ghost"} onClick={() => setDifficulty("easy")}>쉬움</button>
          <button type="button" className={difficulty === "normal" ? "film-btn" : "film-btn ghost"} onClick={() => setDifficulty("normal")}>보통</button>
        </div>
        <button type="button" className="film-btn" onClick={() => { writeBlob("mahjong", createMatch(invited, length, difficulty, nowMs() >>> 0)); fx("tap"); }}>
          패 쌓기
        </button>
      </div>
    );
  }

  const me = match.seats[0];
  const tiles = playerTiles(match, 0);
  const myTurn = match.phase === "discard" && match.turn === 0 && !paused;
  const guide = hint(match);

  return (
    <div className="scroll-pad">
      <style>{`
        .mj-tile { display:inline-flex; min-width:0; flex:1 1 0; max-width:46px; height:52px; flex-direction:column; align-items:center; justify-content:center; border:3px solid var(--dmg-ink); background:var(--dmg-lcd); color:var(--dmg-ink); font-size:12px; line-height:1.05; }
        .mj-tile.back { background:var(--dmg-mid); color:var(--dmg-lcd); }
        .mj-tile.rec { box-shadow: inset 0 0 0 2px var(--dmg-mid); }
        .mj-tile:active { transform: translateY(1px); }
      `}</style>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-black">{roundLabel(match)}</p>
        <button type="button" className="film-btn ghost" onClick={() => setHelp((value) => !value)}>{help ? "닫기" : "역 도움"}</button>
      </div>
      <p className="text-sm font-bold">{match.message}</p>
      <div className="flex flex-wrap items-center gap-1 text-xs">
        <span>도라</span>
        {indicators(match).map((kind, index) => <b key={`${kind}-${index}`} className="mj-tile max-w-8">{tileName(kind)}</b>)}
        <span className="text-dim">다음 {doraKinds(match).map(tileName).join(" ")}</span>
        <span>남음 {Math.max(0, 122 - match.drawAt)}</span>
      </div>
      {match.seats.slice(1).map((seat, index) => (
        <div key={seat.name} className="panel p-2">
          <p className="text-xs font-black">{seat.name} · {seat.points.toLocaleString("ko-KR")}{seat.riichi ? " · 리치" : ""}{match.turn === index + 1 ? " · 차례" : ""}</p>
          <p className="text-[11px] text-dim">버림 {seat.discards.slice(-8).map((discard) => tileName(kindOf(discard.id))).join(" ") || "없음"}</p>
        </div>
      ))}
      {help ? (
        <div className="panel flex flex-col gap-2 p-3">
          {YAKU_HELP.map((item) => (
            <p key={item.name} className="text-sm"><b>{item.name} {item.han}.</b> {item.text}</p>
          ))}
        </div>
      ) : null}
      {guide ? <p className="panel p-2 text-sm font-bold">{guide}</p> : null}
      {match.pending && match.pending.seat === 0 ? (
        <div className="grid grid-cols-2 gap-2">
          {match.pending.ron ? <button type="button" className="film-btn" onClick={() => commit(callRon(match), "win")}>론</button> : null}
          {match.pending.pon ? <button type="button" className="film-btn" onClick={() => commit(callPon(match), "score")}>퐁</button> : null}
          {match.pending.kan ? <button type="button" className="film-btn" onClick={() => commit(callKan(match), "score")}>깡</button> : null}
          {match.pending.chi.map((pattern) => (
            <button key={pattern.join("-")} type="button" className="film-btn" onClick={() => commit(callChi(match, pattern), "score")}>
              치 {pattern.map(tileName).join("")}
            </button>
          ))}
          <button type="button" className="film-btn ghost" onClick={() => commit(passCall(match), "tap")}>패스</button>
        </div>
      ) : null}
      {myTurn && canTsumo(match) ? <button type="button" className="film-btn" onClick={() => commit(callTsumo(match), "win")}>쯔모</button> : null}
      {myTurn ? (
        <div className="flex gap-2">
          <button type="button" className={riichi ? "film-btn" : "film-btn ghost"} disabled={!canRiichi(match)} onClick={() => setRiichi((value) => !value)}>
            {riichi ? "리치 선언 중" : "리치"}
          </button>
          {ankanKinds(match).map((kind) => (
            <button key={kind} type="button" className="film-btn ghost" onClick={() => commit(callAnkan(match, kind), "score")}>{tileName(kind)} 깡</button>
          ))}
        </div>
      ) : null}
      <div className="flex gap-1">
        {tiles.map((id, index) => {
          const drawn = match.tsumo === id && index === tiles.length - 1;
          return (
            <button
              key={`${id}-${index}`}
              type="button"
              className={`mj-tile ${drawn ? "rec" : ""}`}
              disabled={!myTurn}
              aria-label={tileName(kindOf(id))}
              onClick={() => {
                const next = discardTile(match, id, riichi && canRiichi(match));
                if (next === match) return;
                writeBlob("mahjong", next);
                setRiichi(false);
                fx("tap");
              }}
            >
              <b>{tileName(kindOf(id)).slice(0, 1)}</b>
              <span>{tileName(kindOf(id)).slice(1)}</span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-dim">내 버림 {me.discards.map((discard) => tileName(kindOf(discard.id))).join(" ")}</p>
      <div className="grid grid-cols-2 gap-2 text-xs">
        {match.seats.map((seat) => <p key={seat.name}>{seat.name} {seat.points.toLocaleString("ko-KR")}</p>)}
      </div>
      {match.result ? (
        <div className="panel p-3">
          <h2 className="text-xl font-black">{match.result.title}</h2>
          {match.result.lines.map((line) => <p key={line} className="text-sm">{line}</p>)}
        </div>
      ) : null}
      {match.phase === "win" || match.phase === "draw" ? (
        <button type="button" className="film-btn" onClick={() => { writeBlob("mahjong", nextHand(match, nowMs() >>> 0)); fx("tap"); }}>다음 국</button>
      ) : null}
      {match.phase === "match" ? <p className="text-sm font-bold">반이 끝났습니다. 점수가 기록됐어요.</p> : null}
    </div>
  );
}

function commit(next: MahjongState, sound: "tap" | "score" | "win") {
  writeBlob("mahjong", next);
  fx(sound);
}
