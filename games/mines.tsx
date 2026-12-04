"use client";

import { useEffect, useRef, useState } from "react";
import { ResultCard } from "@/components/result-card";
import { INK, LCD, MID, SOFT } from "@/lib/dmg";
import { fx } from "@/lib/feedback";
import {
  MINE_PRESETS,
  clampMineSpec,
  flood,
  makeBoard,
  type MineCell,
  type MinePreset,
  type MineSpec,
} from "@/lib/mines";
import { useLatest } from "@/lib/use-latest";
import { loadSave, writeBlob } from "@/lib/storage";
import { useSave } from "@/lib/use-save";
import type { GameProps } from "@/lib/types";

type MinesBlob = {
  v: 1;
  cols: number;
  rows: number;
  mines: number;
  board: MineCell[] | null;
  dead: boolean;
  won: boolean;
  startedAt: number | null;
  flagMode: boolean;
  zoom: number;
  panX: number;
  panY: number;
};

type View = { zoom: number; panX: number; panY: number };

function isBlob(value: unknown): value is MinesBlob {
  return Boolean(value && typeof value === "object" && (value as MinesBlob).v === 1);
}

function fresh(spec: MineSpec, flagMode = false): MinesBlob {
  return { v: 1, ...spec, board: null, dead: false, won: false, startedAt: null, flagMode, zoom: 28, panX: 0, panY: 0 };
}

export function minesHaveBoard(value: unknown) {
  return isBlob(value);
}

export function MinesSetup({ onBegin }: { onBegin: () => void }) {
  const [custom, setCustom] = useState({ cols: 20, rows: 20, mines: 60 });
  const pick = (spec: MineSpec) => {
    writeBlob("mines", fresh(spec));
    onBegin();
  };
  return (
    <div className="mt-3 flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        {(Object.keys(MINE_PRESETS) as MinePreset[]).map((id) => {
          const preset = MINE_PRESETS[id];
          return (
            <button key={id} type="button" className="choice" onClick={() => pick(preset)}>
              <span>{preset.name}</span>
              <span className="text-xs text-dim">{preset.cols}×{preset.rows} · {preset.mines}</span>
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {(["cols", "rows", "mines"] as const).map((key) => (
          <label key={key} className="text-xs font-bold">
            {key === "cols" ? "가로" : key === "rows" ? "세로" : "지뢰"}
            <input className="mt-1 w-full border-4 border-accent bg-film p-2" inputMode="numeric" value={custom[key]} onChange={(event) => setCustom((current) => ({ ...current, [key]: Number(event.target.value) }))} />
          </label>
        ))}
      </div>
      <button type="button" className="film-btn w-full" onClick={() => pick(clampMineSpec(custom.cols, custom.rows, custom.mines))}>
        이 크기로
      </button>
    </div>
  );
}

export function MinesGame({ paused, onScore, onRestart }: GameProps) {
  const save = useSave();
  const game = isBlob(save.blobs.mines) ? save.blobs.mines : null;
  const scoreRef = useLatest(onScore);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ zoom: game?.zoom ?? 28, panX: game?.panX ?? 0, panY: game?.panY ?? 0 });
  const pointers = useRef(new Map<number, { x: number; y: number; sx: number; sy: number; moved: boolean }>());
  const pinch = useRef<number | null>(null);
  const hold = useRef<number | null>(null);
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!game?.startedAt || game.dead || game.won || paused) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [game?.startedAt, game?.dead, game?.won, paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !game) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1));
    const pw = Math.max(1, Math.round(rect.width * dpr));
    const ph = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, rect.width, rect.height);
    const cell = view.current.zoom;
    const c0 = Math.max(0, Math.floor(view.current.panX / cell));
    const r0 = Math.max(0, Math.floor(view.current.panY / cell));
    const c1 = Math.min(game.cols, Math.ceil((view.current.panX + rect.width) / cell) + 1);
    const r1 = Math.min(game.rows, Math.ceil((view.current.panY + rect.height) / cell) + 1);
    for (let row = r0; row < r1; row += 1) {
      for (let col = c0; col < c1; col += 1) {
        const index = row * game.cols + col;
        const item = game.board?.[index];
        const x = Math.round(col * cell - view.current.panX);
        const y = Math.round(row * cell - view.current.panY);
        const open = Boolean(item?.open);
        ctx.fillStyle = !item || !open ? MID : item.mine ? INK : SOFT;
        ctx.fillRect(x, y, Math.ceil(cell) - 1, Math.ceil(cell) - 1);
        if (item?.flag && !open) {
          ctx.fillStyle = LCD;
          ctx.fillRect(x + cell * 0.42, y + 3, Math.max(2, cell * 0.12), cell - 6);
        } else if (open && item && !item.mine && item.n) {
          ctx.fillStyle = INK;
          ctx.font = `700 ${Math.max(11, Math.floor(cell * 0.46))}px Galmuri11, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(item.n), x + cell / 2, y + cell / 2);
        } else if (open && item?.mine) {
          ctx.fillStyle = LCD;
          ctx.fillRect(x + cell * 0.28, y + cell * 0.28, cell * 0.44, cell * 0.44);
        }
      }
    }
  }, [game, tick, paused]);

  if (!game) {
    return <p className="grid h-full place-items-center px-6 text-center text-sm">시작 카드에서 판 크기를 고르세요</p>;
  }

  const seconds = game.startedAt ? Math.max(0, ((now || game.startedAt) - game.startedAt) / 1000) : 0;
  const flags = game.board?.filter((cell) => cell.flag).length ?? 0;

  const cellAt = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const x = clientX - rect.left + view.current.panX;
    const y = clientY - rect.top + view.current.panY;
    const col = Math.floor(x / view.current.zoom);
    const row = Math.floor(y / view.current.zoom);
    if (col < 0 || row < 0 || col >= game.cols || row >= game.rows) return null;
    return row * game.cols + col;
  };

  const liveGame = () => {
    const saved = loadSave().blobs.mines;
    return isBlob(saved) ? saved : game;
  };

  const persistView = (patch: Partial<MinesBlob> = {}) => {
    const base = liveGame();
    if (!base) return;
    writeBlob("mines", {
      ...base,
      ...patch,
      zoom: view.current.zoom,
      panX: view.current.panX,
      panY: view.current.panY,
    });
  };

  const reveal = (index: number) => {
    const current = liveGame();
    if (!current || paused || current.dead || current.won) return;
    const base = current.board ?? makeBoard(current, index);
    const cell = base[index];
    if (!cell || cell.open || cell.flag) return;
    const startedAt = current.startedAt ?? Date.now();
    if (cell.mine) {
      fx("fail");
      persistView({ board: base.map((item) => ({ ...item, open: item.open || item.mine })), dead: true, startedAt });
      return;
    }
    const opened = flood(base, index, current.cols, current.rows);
    const safe = opened.filter((item) => !item.mine).length;
    const shown = opened.filter((item) => item.open && !item.mine).length;
    const won = shown === safe;
    if (won) {
      scoreRef.current(Math.max(0.1, (Date.now() - startedAt) / 1000));
      fx("win");
    } else fx("tap");
    persistView({ board: opened, won, dead: false, startedAt });
  };

  const toggleFlag = (index: number) => {
    const current = liveGame();
    if (!current.board || paused || current.dead || current.won || current.board[index].open) return;
    const board = current.board.map((cell, i) => (i === index ? { ...cell, flag: !cell.flag } : cell));
    fx("hit");
    persistView({ board });
  };

  return (
    <div className="relative flex h-full flex-col">
      <div className="flex flex-none flex-wrap items-center gap-2 px-3 py-2 text-sm font-bold">
        <span>지뢰 {game.mines - flags}</span>
        <span>{seconds.toFixed(0)}초</span>
        <button type="button" className={game.flagMode ? "film-btn" : "film-btn ghost"} onClick={() => persistView({ flagMode: !game.flagMode })}>
          {game.flagMode ? "깃발" : "열기"}
        </button>
        <button type="button" className="film-btn ghost" onClick={() => { view.current.zoom = Math.min(64, view.current.zoom + 6); setTick((value) => value + 1); }}>＋</button>
        <button type="button" className="film-btn ghost" onClick={() => { view.current.zoom = Math.max(16, view.current.zoom - 6); setTick((value) => value + 1); }}>－</button>
        <button type="button" className="film-btn ghost" onClick={() => { writeBlob("mines", null); onRestart(); }}>크기</button>
      </div>
      <div className="relative min-h-0 flex-1">
      <canvas
        ref={canvasRef}
        className="game-canvas"
        role="application"
        aria-label="지뢰찾기. 탭하면 열고, 깃발 모드나 길게 누르기로 표시합니다"
        onPointerDown={(event) => {
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY, sx: event.clientX, sy: event.clientY, moved: false });
          if (pointers.current.size === 1) {
            const index = cellAt(event.clientX, event.clientY);
            if (hold.current) window.clearTimeout(hold.current);
            hold.current = window.setTimeout(() => {
              hold.current = null;
              if (index != null) toggleFlag(index);
            }, 420);
          }
        }}
        onPointerMove={(event) => {
          const point = pointers.current.get(event.pointerId);
          if (!point) return;
          const travel = Math.hypot(event.clientX - point.sx, event.clientY - point.sy);
          if (travel > 12) {
            point.moved = true;
            if (hold.current) {
              window.clearTimeout(hold.current);
              hold.current = null;
            }
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.setPointerCapture(event.pointerId);
            }
          }
          if (pointers.current.size >= 2) {
            const pts = [...pointers.current.values()];
            const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
            if (pinch.current) {
              view.current.zoom = Math.max(16, Math.min(72, view.current.zoom * (dist / pinch.current)));
            }
            pinch.current = dist;
            setTick((value) => value + 1);
          } else if (point.moved) {
            view.current.panX = Math.max(0, view.current.panX - (event.clientX - point.x));
            view.current.panY = Math.max(0, view.current.panY - (event.clientY - point.y));
            setTick((value) => value + 1);
          }
          point.x = event.clientX;
          point.y = event.clientY;
        }}
        onPointerUp={(event) => {
          const point = pointers.current.get(event.pointerId);
          pointers.current.delete(event.pointerId);
          if (pointers.current.size < 2) pinch.current = null;
          const shortTap = Boolean(point && !point.moved && hold.current);
          if (hold.current) {
            window.clearTimeout(hold.current);
            hold.current = null;
          }
          if (shortTap) {
            const index = cellAt(event.clientX, event.clientY);
            if (index != null) {
              if (liveGame().flagMode) toggleFlag(index);
              else reveal(index);
            }
          } else if (point?.moved) {
            persistView();
          }
        }}
        onPointerCancel={(event) => {
          const point = pointers.current.get(event.pointerId);
          pointers.current.delete(event.pointerId);
          pinch.current = null;
          const shortTap = Boolean(point && !point.moved && hold.current);
          if (hold.current) {
            window.clearTimeout(hold.current);
            hold.current = null;
          }
          if (shortTap) {
            const index = cellAt(event.clientX, event.clientY);
            if (index != null) {
              if (liveGame().flagMode) toggleFlag(index);
              else reveal(index);
            }
          }
        }}
      />
      </div>
      {game.dead ? <ResultCard title="지뢰예요" detail="첫 칸과 그 주변은 안전해요" onRestart={() => { writeBlob("mines", fresh(game)); onRestart(); }} /> : null}
      {game.won ? <ResultCard title="다 찾았어요" detail={`${seconds.toFixed(1)}초`} onRestart={() => { writeBlob("mines", fresh(game)); onRestart(); }} /> : null}
    </div>
  );
}
