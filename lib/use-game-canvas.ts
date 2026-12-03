"use client";

import { useLayoutEffect, useRef } from "react";
import { LCD } from "@/lib/dmg";
import { useLatest } from "@/lib/use-latest";

export type InputFrame = {
  x: number;
  y: number;
  down: boolean;
  pressed: boolean;
  released: boolean;
  tap: boolean;
  swipe: "left" | "right" | "up" | "down" | null;
  key: string | null;
  keys: Set<string>;
};

export type GameFrame = {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  dt: number;
  running: boolean;
  input: InputFrame;
  /** CSS pixels per internal LCD pixel. Drawing stays in CSS pixels. */
  pixel: number;
};

type PointerState = {
  x: number;
  y: number;
  down: boolean;
  pressed: boolean;
  released: boolean;
  tap: boolean;
  swipe: InputFrame["swipe"];
  key: string | null;
  keys: Set<string>;
  startX: number;
  startY: number;
  startT: number;
  moved: boolean;
};

function attachInput(el: HTMLElement) {
  const state: PointerState = {
    x: 0,
    y: 0,
    down: false,
    pressed: false,
    released: false,
    tap: false,
    swipe: null,
    key: null,
    keys: new Set(),
    startX: 0,
    startY: 0,
    startT: 0,
    moved: false,
  };

  const local = (event: PointerEvent) => {
    const rect = el.getBoundingClientRect();
    state.x = event.clientX - rect.left;
    state.y = event.clientY - rect.top;
  };

  const onDown = (event: PointerEvent) => {
    el.setPointerCapture?.(event.pointerId);
    local(event);
    state.down = true;
    state.pressed = true;
    state.startX = state.x;
    state.startY = state.y;
    state.startT = performance.now();
    state.moved = false;
  };
  const onMove = (event: PointerEvent) => {
    local(event);
    if (!state.down) return;
    if (Math.hypot(state.x - state.startX, state.y - state.startY) > 12) state.moved = true;
  };
  const onUp = (event: PointerEvent) => {
    local(event);
    const dx = state.x - state.startX;
    const dy = state.y - state.startY;
    const dist = Math.hypot(dx, dy);
    const quick = performance.now() - state.startT < 700;
    if (state.down && dist >= 28 && quick) {
      if (Math.abs(dx) > Math.abs(dy)) state.swipe = dx > 0 ? "right" : "left";
      else state.swipe = dy > 0 ? "down" : "up";
    } else if (state.down && dist < 14) {
      state.tap = true;
    }
    state.down = false;
    state.released = true;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(event.key)) {
      event.preventDefault();
    }
    state.keys.add(event.key);
    state.key = event.key;
  };
  const onKeyUp = (event: KeyboardEvent) => {
    state.keys.delete(event.key);
  };

  const armAt = performance.now() + 280;
  const armed = () => performance.now() >= armAt;
  const onDownArmed = (event: PointerEvent) => {
    if (!armed()) return;
    onDown(event);
  };
  const onMoveArmed = (event: PointerEvent) => {
    if (!armed()) return;
    onMove(event);
  };
  const onUpArmed = (event: PointerEvent) => {
    if (!state.down || !armed()) {
      state.down = false;
      return;
    }
    onUp(event);
  };

  el.addEventListener("pointerdown", onDownArmed);
  el.addEventListener("pointermove", onMoveArmed);
  el.addEventListener("pointerup", onUpArmed);
  el.addEventListener("pointercancel", onUpArmed);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  return {
    consume(): InputFrame {
      const snap: InputFrame = {
        x: state.x,
        y: state.y,
        down: state.down,
        pressed: state.pressed,
        released: state.released,
        tap: state.tap,
        swipe: state.swipe,
        key: state.key,
        keys: new Set(state.keys),
      };
      state.pressed = false;
      state.released = false;
      state.tap = false;
      state.swipe = null;
      state.key = null;
      return snap;
    },
    destroy() {
      el.removeEventListener("pointerdown", onDownArmed);
      el.removeEventListener("pointermove", onMoveArmed);
      el.removeEventListener("pointerup", onUpArmed);
      el.removeEventListener("pointercancel", onUpArmed);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    },
  };
}

export function useGameCanvas(
  paused: boolean,
  onFrame: (frame: GameFrame) => void,
) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pausedRef = useLatest(paused);
  const onFrameRef = useLatest(onFrame);

  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    const off = document.createElement("canvas");
    const octx = off.getContext("2d", { alpha: false });
    if (!ctx || !octx) return;
    const input = attachInput(canvas);
    let raf = 0;
    let last = performance.now();
    let pixel = 2;
    void document.fonts?.load("16px Galmuri11");
    void document.fonts?.load("700 16px Galmuri11");

    const fontDesc = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, "font");
    const lineDesc = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, "lineWidth");
    if (fontDesc?.set && fontDesc.get) {
      Object.defineProperty(octx, "font", {
        configurable: true,
        get() {
          return fontDesc.get!.call(octx);
        },
        set(value: string) {
          const next = String(value)
            .replace(/(\d+(?:\.\d+)?)px/g, (_, raw: string) => {
              const buffer = Math.max(8, Math.round(Number(raw) / pixel));
              return `${buffer * pixel}px`;
            })
            .replace(/sans-serif/gi, "Galmuri11, sans-serif");
          fontDesc.set!.call(octx, /Galmuri11/.test(next) ? next : `${next}, Galmuri11, sans-serif`);
        },
      });
    }
    if (lineDesc?.set && lineDesc.get) {
      Object.defineProperty(octx, "lineWidth", {
        configurable: true,
        get() {
          return lineDesc.get!.call(octx);
        },
        set(value: number) {
          const snapped = Math.max(pixel, Math.round(Number(value) / pixel) * pixel);
          lineDesc.set!.call(octx, snapped);
        },
      });
    }

    const frame = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const parent = canvas.parentElement;
      const capW = parent && parent.clientWidth > 2 ? parent.clientWidth : rect.width;
      const capH = parent && parent.clientHeight > 2 ? parent.clientHeight : rect.height;
      const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1));
      const w = Math.max(1, Math.min(rect.width || capW, capW || rect.width));
      const h = Math.max(1, Math.min(rect.height || capH, capH || rect.height));
      pixel = Math.max(1, Math.floor(Math.min(w / 160, h / 144)));
      const bw = Math.max(1, Math.floor(w / pixel));
      const bh = Math.max(1, Math.floor(h / pixel));
      if (off.width !== bw || off.height !== bh) {
        off.width = bw;
        off.height = bh;
      }
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      octx.setTransform(1 / pixel, 0, 0, 1 / pixel, 0, 0);
      octx.imageSmoothingEnabled = false;
      const hidden = document.hidden;
      const running = !hidden && !pausedRef.current && w > 2 && h > 2;
      const dt = running ? Math.min(0.033, (now - last) / 1000) : 0;
      last = now;
      onFrameRef.current({
        ctx: octx,
        w,
        h,
        dt,
        running,
        pixel,
        input: input.consume(),
      });
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = LCD;
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(off, 0, 0, bw * pixel, bh * pixel);
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      frame(now);
    };

    frame(performance.now());
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      input.destroy();
    };
  }, [onFrameRef, pausedRef]);

  return ref;
}
