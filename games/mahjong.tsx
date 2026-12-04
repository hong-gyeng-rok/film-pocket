"use client";

import { useEffect, useMemo, useState } from "react";
import { PlayControlSlot } from "@/components/play-controls";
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
  riichiDiscards,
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
  const [confirmMode, setConfirmMode] = useState(false);
  const [armedTile, setArmedTile] = useState<number | null>(null);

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
    }, 520);
    return () => window.clearTimeout(timer);
  }, [match, paused]);

  const doraSet = useMemo(() => new Set(match ? doraKinds(match) : []), [match]);
  const riichiAllowed = useMemo(() => {
    if (!match || !riichi || !canRiichi(match)) return null;
    return new Set(riichiDiscards(match, 0));
  }, [match, riichi]);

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
  const pendingForMe = match.pending && match.pending.seat === 0 && !paused ? match.pending : null;
  const ankans = myTurn ? ankanKinds(match) : [];
  const tsumoReady = myTurn && canTsumo(match);
  const riichiReady = myTurn && canRiichi(match);

  const handleTileTap = (id: number) => {
    if (!myTurn) return;
    if (riichiAllowed && !riichiAllowed.has(id)) {
      fx("hit");
      return;
    }
    if (confirmMode && armedTile !== id) {
      setArmedTile(id);
      fx("tap");
      return;
    }
    const next = discardTile(match, id, riichi && riichiReady);
    if (next === match) return;
    writeBlob("mahjong", next);
    setRiichi(false);
    setArmedTile(null);
    fx(riichi && riichiReady ? "score" : "tap");
  };

  return (
    <div className="scroll-pad" data-play>
      <style>{`
        .mj-tile { display:inline-flex; min-width:0; flex:1 1 0; max-width:46px; height:56px; flex-direction:column; align-items:center; justify-content:center; border:3px solid var(--dmg-ink); background:var(--dmg-lcd); color:var(--dmg-ink); font-size:12px; line-height:1.05; position:relative; }
        .mj-tile.back { background:var(--dmg-mid); color:var(--dmg-lcd); }
        .mj-tile.rec { box-shadow: inset 0 0 0 2px var(--dmg-mid); }
        .mj-tile.armed { background: var(--dmg-ink); color: var(--dmg-lcd); transform: translateY(-4px); }
        .mj-tile.dimmed { opacity: 0.35; }
        .mj-tile:active { transform: translateY(1px); }
      `}</style>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-black">{roundLabel(match)}</p>
        <div className="flex gap-1.5">
          <button
            type="button"
            className={confirmMode ? "film-btn min-h-[36px] px-2 text-xs" : "film-btn ghost min-h-[36px] px-2 text-xs"}
            aria-pressed={confirmMode}
            onClick={() => {
              setConfirmMode((v) => !v);
              setArmedTile(null);
            }}
          >
            확인 버림
          </button>
          <button type="button" className="film-btn ghost min-h-[36px] px-2 text-xs" onClick={() => setHelp((value) => !value)}>
            {help ? "닫기" : "역 도움"}
          </button>
        </div>
      </div>

      <p className="panel p-2 text-sm font-bold">{match.message}</p>

      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
        <span>표시</span>
        {indicators(match).map((kind, index) => (
          <b key={`${kind}-${index}`} className="mj-tile h-8 max-w-8 text-[11px]">{tileName(kind)}</b>
        ))}
        <span className="text-dim">도라★ {doraKinds(match).map(tileName).join(" ")}</span>
        <span className="ml-auto">남은 패 {Math.max(0, 122 - match.drawAt)}</span>
      </div>

      {help ? (
        <div className="panel flex flex-col gap-1.5 p-3">
          {YAKU_HELP.map((item) => (
            <p key={item.name} className="text-xs"><b>{item.name} {item.han}판.</b> {item.text}</p>
          ))}
        </div>
      ) : null}

      <div className="flex flex-col gap-1.5">
        {match.seats.slice(1).map((seat, index) => {
          const isTurn = match.turn === index + 1 && match.phase === "discard";
          return (
            <div
              key={seat.name}
              className="panel p-2"
              style={isTurn ? { boxShadow: "inset 0 0 0 3px var(--dmg-ink)" } : undefined}
            >
              <p className="text-xs font-black">
                {seat.name} · {seat.points.toLocaleString("ko-KR")}
                {seat.riichi ? " · [리치]" : ""}
                {isTurn ? " · 차례" : ""}
              </p>
              {seat.melds.length > 0 ? (
                <p className="text-[11px] font-bold">
                  부로 {seat.melds.map((m) => m.kinds.map(tileName).join("")).join(" · ")}
                </p>
              ) : null}
              <p className="text-[11px] text-dim">
                버림 {seat.discards.slice(-10).map((discard) => tileName(kindOf(discard.id))).join(" ") || "없음"}
              </p>
            </div>
          );
        })}
      </div>

      {guide ? (
        <p className="panel p-2 text-xs font-black" style={{ background: "var(--dmg-soft)" }}>
          {guide}
          {riichiAllowed ? " · 리치 가능한 패만 선택하세요" : ""}
        </p>
      ) : null}

      {me.melds.length > 0 ? (
        <p className="text-xs font-bold">
          내 부로 {me.melds.map((m) => m.kinds.map(tileName).join("")).join(" · ")}
        </p>
      ) : null}

      {/* Player hand with drawn tile gap, dora star, and riichi discard filter */}
      <div className="flex gap-1 pt-1">
        {tiles.map((id, index) => {
          const drawn = match.tsumo === id && index === tiles.length - 1;
          const isDora = doraSet.has(kindOf(id));
          const blockedByRiichi = riichiAllowed != null && !riichiAllowed.has(id);
          const isArmed = confirmMode && armedTile === id;
          const label = tileName(kindOf(id));
          return (
            <button
              key={`${id}-${index}`}
              type="button"
              className={`mj-tile ${drawn ? "rec ml-1.5" : ""} ${isArmed ? "armed" : ""} ${blockedByRiichi ? "dimmed" : ""}`}
              disabled={!myTurn || blockedByRiichi}
              aria-label={label}
              aria-pressed={isArmed}
              onClick={() => handleTileTap(id)}
            >
              {isDora ? <span className="absolute top-0 right-0.5 text-[8px] font-black">★</span> : null}
              <b>{label.slice(0, 1)}</b>
              <span>{label.slice(1)}</span>
            </button>
          );
        })}
      </div>

      <p className="text-xs text-dim">
        내 버림 {me.discards.map((discard) => tileName(kindOf(discard.id))).join(" ") || "없음"}
      </p>

      <div className="panel grid grid-cols-2 gap-1 p-2 text-xs font-bold">
        {match.seats.map((seat) => (
          <p key={seat.name}>
            {seat.name} {seat.points.toLocaleString("ko-KR")}
            {seat.riichi ? " · 리치" : ""}
          </p>
        ))}
      </div>

      {match.result ? (
        <div className="panel gb-pop p-3">
          <h2 className="text-xl font-black">{match.result.title}</h2>
          {match.result.lines.map((line) => <p key={line} className="text-sm font-bold">{line}</p>)}
        </div>
      ) : null}
      {match.phase === "match" ? <p className="text-sm font-bold">반이 끝났습니다. 점수가 기록됐어요.</p> : null}

      <PlayControlSlot>
        <div className="hand-actions">
          {pendingForMe ? (
            <div className="grid grid-cols-2 gap-2">
              {pendingForMe.ron ? <button type="button" className="film-btn" onClick={() => commit(callRon(match), "win")}>론</button> : null}
              {pendingForMe.pon ? <button type="button" className="film-btn" onClick={() => commit(callPon(match), "score")}>퐁</button> : null}
              {pendingForMe.kan ? <button type="button" className="film-btn" onClick={() => commit(callKan(match), "score")}>깡</button> : null}
              {pendingForMe.chi.map((pattern) => (
                <button key={pattern.join("-")} type="button" className="film-btn" onClick={() => commit(callChi(match, pattern), "score")}>
                  치 {pattern.map(tileName).join("")}
                </button>
              ))}
              <button type="button" className="film-btn ghost" onClick={() => commit(passCall(match), "tap")}>패스</button>
            </div>
          ) : null}
          {tsumoReady ? (
            <button type="button" className="film-btn" onClick={() => commit(callTsumo(match), "win")}>쯔모 화료!</button>
          ) : null}
          {myTurn && (riichiReady || ankans.length > 0) ? (
            <div className="flex flex-wrap gap-2">
              {riichiReady ? (
                <button
                  type="button"
                  className={riichi ? "film-btn flex-1" : "film-btn ghost flex-1"}
                  onClick={() => {
                    setRiichi((value) => !value);
                    setArmedTile(null);
                    fx("tap");
                  }}
                >
                  {riichi ? "리치 취소" : "리치 선언"}
                </button>
              ) : null}
              {ankans.map((kind) => (
                <button key={kind} type="button" className="film-btn ghost" onClick={() => commit(callAnkan(match, kind), "score")}>
                  {tileName(kind)} 깡
                </button>
              ))}
            </div>
          ) : null}
          {match.phase === "win" || match.phase === "draw" ? (
            <button type="button" className="film-btn" onClick={() => { setRiichi(false); setArmedTile(null); writeBlob("mahjong", nextHand(match, nowMs() >>> 0)); fx("tap"); }}>
              다음 국
            </button>
          ) : null}
        </div>
      </PlayControlSlot>
    </div>
  );
}

function commit(next: MahjongState, sound: "tap" | "score" | "win") {
  writeBlob("mahjong", next);
  fx(sound);
}
