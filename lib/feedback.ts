import { liveSettings } from "@/lib/storage";

export type FxKind = "tap" | "score" | "fail" | "win" | "merge" | "hit";

let ctx: AudioContext | null = null;

function context() {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!ctx) ctx = new Ctx();
  if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
  return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType, gain = 0.05, delay = 0) {
  const audio = context();
  if (!audio || audio.state === "suspended") return;
  const now = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const amp = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(amp);
  amp.connect(audio.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function buzz(pattern: number | number[]) {
  if (!liveSettings.haptics) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* optional */
  }
}

export function fx(kind: FxKind) {
  if (!liveSettings.muted) {
    if (kind === "tap") tone(520, 0.05, "square", 0.03);
    if (kind === "hit") tone(180, 0.04, "square", 0.04);
    if (kind === "score") {
      tone(660, 0.07, "square", 0.04);
      tone(880, 0.09, "square", 0.04, 0.07);
    }
    if (kind === "merge") tone(420, 0.08, "square", 0.05);
    if (kind === "fail") {
      tone(196, 0.08, "square", 0.04);
      tone(98, 0.18, "square", 0.04, 0.08);
    }
    if (kind === "win") {
      tone(523, 0.08, "square", 0.04);
      tone(659, 0.08, "square", 0.04, 0.08);
      tone(784, 0.14, "square", 0.045, 0.16);
    }
  }
  if (kind === "tap") buzz(10);
  if (kind === "hit") buzz(8);
  if (kind === "score" || kind === "merge") buzz(14);
  if (kind === "fail") buzz([28, 36, 28]);
  if (kind === "win") buzz([16, 24, 16, 24, 36]);
}

const MERGE_SCALE = [262, 294, 330, 349, 392, 440, 494, 523, 587, 659, 784, 880];

export function fxMergeTone(step: number) {
  const index = Math.max(0, Math.min(MERGE_SCALE.length - 1, step));
  if (!liveSettings.muted) {
    tone(MERGE_SCALE[index], 0.1, "square", 0.05);
    tone(MERGE_SCALE[index] * 2, 0.06, "square", 0.025, 0.05);
  }
  buzz(step >= 6 ? [8, 24, 14] : 12);
}

export function unlockAudio() {
  context();
}
