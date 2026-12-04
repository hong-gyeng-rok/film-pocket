"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLatest } from "@/lib/use-latest";

export type TwinButton = { id: string; nx: number; ny: number; label: string };

export type TwinFrame = {
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  aiming: boolean;
  held: Record<string, boolean>;
  pressed: Record<string, boolean>;
  stick: { x: number; y: number; dx: number; dy: number; active: boolean } | null;
  aimStick: { x: number; y: number; dx: number; dy: number } | null;
};

type PointerRec = {
  x: number;
  y: number;
  sx: number;
  sy: number;
  side: "L" | "R";
  button: string | null;
};

const RADIUS = 42;

export function attachTwin(
  el: HTMLElement,
  options: { aim: boolean; buttons: TwinButton[]; keys?: Record<string, string> },
) {
  const pointers = new Map<number, PointerRec>();
  const keys = new Set<string>();
  let moveId: number | null = null;
  let aimId: number | null = null;
  const buttonPointer = new Map<string, number>();
  let prev: Record<string, boolean> = {};

  const hitButton = (x: number, y: number, w: number, h: number) => {
    for (const button of options.buttons) {
      const bx = button.nx * w;
      const by = button.ny * h;
      if (Math.hypot(x - bx, y - by) <= 36) return button.id;
    }
    return null;
  };

  const onDown = (event: PointerEvent) => {
    const rect = el.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const target = event.target instanceof Element ? event.target : null;
    const deckMode = Boolean(el.querySelector("[data-stick]"));
    const named = target?.closest("[data-btn]")?.getAttribute("data-btn") ?? null;
    const onMovePad = Boolean(target?.closest("[data-stick]"));
    const onAimPad = Boolean(target?.closest("[data-aim]"));
    const side = onMovePad || (!deckMode && x < rect.width / 2) ? "L" : "R";
    const button = named ?? (deckMode || side === "L" ? null : hitButton(x, y, rect.width, rect.height));
    pointers.set(event.pointerId, { x, y, sx: x, sy: y, side, button });
    if ((onMovePad || (!deckMode && side === "L")) && moveId == null) moveId = event.pointerId;
    if (button) buttonPointer.set(button, event.pointerId);
    else if ((onAimPad || (!deckMode && side === "R" && options.aim)) && aimId == null) aimId = event.pointerId;
    try {
      el.setPointerCapture?.(event.pointerId);
    } catch {
      /* synthetic pointer events have nothing to capture */
    }
  };
  const onMove = (event: PointerEvent) => {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    const rect = el.getBoundingClientRect();
    point.x = event.clientX - rect.left;
    point.y = event.clientY - rect.top;
  };
  const onUp = (event: PointerEvent) => {
    const point = pointers.get(event.pointerId);
    pointers.delete(event.pointerId);
    if (moveId === event.pointerId) moveId = null;
    if (aimId === event.pointerId) aimId = null;
    if (point?.button && buttonPointer.get(point.button) === event.pointerId) buttonPointer.delete(point.button);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "BUTTON")) return;
    keys.add(event.key.toLowerCase());
    if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(event.key.toLowerCase())) event.preventDefault();
  };
  const onKeyUp = (event: KeyboardEvent) => {
    keys.delete(event.key.toLowerCase());
  };

  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", onUp);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  return {
    read(): TwinFrame {
      const held: Record<string, boolean> = {};
      for (const button of options.buttons) held[button.id] = buttonPointer.has(button.id);
      const keyMap = options.keys ?? {};
      for (const [key, id] of Object.entries(keyMap)) {
        if (keys.has(key)) held[id] = true;
      }
      let moveX = 0;
      let moveY = 0;
      let stick: TwinFrame["stick"] = null;
      const move = moveId == null ? null : pointers.get(moveId);
      if (move) {
        const dx = move.x - move.sx;
        const dy = move.y - move.sy;
        const mag = Math.hypot(dx, dy);
        const scale = mag > RADIUS ? RADIUS / mag : 1;
        moveX = (dx * scale) / RADIUS;
        moveY = (dy * scale) / RADIUS;
        stick = { x: move.sx, y: move.sy, dx: dx * scale, dy: dy * scale, active: true };
      } else {
        if (keys.has("a") || keys.has("arrowleft")) moveX -= 1;
        if (keys.has("d") || keys.has("arrowright")) moveX += 1;
        if (keys.has("w") || keys.has("arrowup")) moveY -= 1;
        if (keys.has("s") || keys.has("arrowdown")) moveY += 1;
        const mag = Math.hypot(moveX, moveY);
        if (mag > 1) {
          moveX /= mag;
          moveY /= mag;
        }
      }
      let aimX = 0;
      let aimY = 0;
      let aimStick: TwinFrame["aimStick"] = null;
      const aim = aimId == null ? null : pointers.get(aimId);
      if (aim) {
        const dx = aim.x - aim.sx;
        const dy = aim.y - aim.sy;
        const mag = Math.hypot(dx, dy);
        const scale = mag > RADIUS ? RADIUS / mag : 1;
        aimX = (dx * scale) / RADIUS;
        aimY = (dy * scale) / RADIUS;
        aimStick = { x: aim.sx, y: aim.sy, dx: dx * scale, dy: dy * scale };
      }
      const aiming = Math.hypot(aimX, aimY) > 0.2;
      const pressed: Record<string, boolean> = {};
      for (const id of Object.keys(held)) pressed[id] = Boolean(held[id] && !prev[id]);
      prev = { ...held };
      return { moveX, moveY, aimX, aimY, aiming, held, pressed, stick, aimStick };
    },
    destroy() {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    },
  };
}

export function useTwinStage(
  paused: boolean,
  options: { aim: boolean; buttons: TwinButton[]; keys?: Record<string, string> },
  onFrame: (frame: { ctx: CanvasRenderingContext2D; canvas: HTMLCanvasElement; w: number; h: number; dt: number; input: TwinFrame }) => void,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const deckRef = useRef<HTMLDivElement | null>(null);
  const [deckTick, setDeckTick] = useState(0);
  const pausedRef = useLatest(paused);
  const frameRef = useLatest(onFrame);
  const optionsRef = useLatest(options);
  const bindDeck = useCallback((node: HTMLDivElement | null) => {
    if (deckRef.current === node) return;
    deckRef.current = node;
    setDeckTick((value) => value + 1);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const deck = deckRef.current;
    if (!canvas || !deck) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const input = attachTwin(deck, optionsRef.current);
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      const dpr = Math.max(1, Math.min(2, Math.round(window.devicePixelRatio || 1)));
      const pw = w * dpr;
      const ph = h * dpr;
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      const dt = !pausedRef.current && !document.hidden ? Math.min(0.033, (now - last) / 1000) : 0;
      last = now;
      const frame = input.read();
      syncDeck(deck, frame);
      frameRef.current({ ctx, canvas, w, h, dt, input: frame });
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      input.destroy();
    };
  }, [deckTick, frameRef, optionsRef, pausedRef]);

  return { canvasRef, bindDeck };
}

function syncDeck(deck: HTMLElement, input: TwinFrame) {
  const move = deck.querySelector<HTMLElement>("[data-knob='move']");
  if (move) move.style.transform = `translate(${input.stick?.dx ?? 0}px, ${input.stick?.dy ?? 0}px)`;
  deck.querySelector("[data-stick]")?.classList.toggle("held", Boolean(input.stick?.active));
  const aim = deck.querySelector<HTMLElement>("[data-knob='aim']");
  if (aim) aim.style.transform = `translate(${input.aimStick?.dx ?? 0}px, ${input.aimStick?.dy ?? 0}px)`;
  deck.querySelector("[data-aim]")?.classList.toggle("held", input.aiming);
  deck.querySelectorAll<HTMLElement>("[data-btn]").forEach((button) => {
    const id = button.dataset.btn ?? "";
    button.classList.toggle("held", Boolean(input.held[id]));
  });
}

