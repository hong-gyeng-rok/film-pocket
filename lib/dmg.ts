/** Four-shade palettes. Canvas code reads the live INK/MID/SOFT/LCD bindings. */

export type ThemeId = "dmg" | "pocket" | "amber" | "mist";

export type Palette = {
  id: ThemeId;
  name: string;
  ink: string;
  mid: string;
  soft: string;
  lcd: string;
};

export const THEMES: Record<ThemeId, Palette> = {
  dmg: { id: "dmg", name: "포켓 그린", ink: "#0F380F", mid: "#306230", soft: "#8BAC0F", lcd: "#9BBC0F" },
  pocket: { id: "pocket", name: "포켓 그레이", ink: "#141414", mid: "#555555", soft: "#A3A3A3", lcd: "#E8E8E8" },
  amber: { id: "amber", name: "호박", ink: "#2A1800", mid: "#6B4510", soft: "#C49A45", lcd: "#F6E2A8" },
  mist: { id: "mist", name: "안개", ink: "#102028", mid: "#245066", soft: "#7EADC2", lcd: "#D7E7EF" },
};

export const THEME_KEY = "film-pocket-theme";

export let INK = THEMES.dmg.ink;
export let MID = THEMES.dmg.mid;
export let SOFT = THEMES.dmg.soft;
export let LCD = THEMES.dmg.lcd;

let themeId: ThemeId = "dmg";
const listeners = new Set<() => void>();

export function shadeColor(token: string) {
  if (token === "1") return INK;
  if (token === "2") return MID;
  if (token === "3") return SOFT;
  if (token === "4") return LCD;
  return "";
}

export function isThemeId(value: string | null | undefined): value is ThemeId {
  return value === "dmg" || value === "pocket" || value === "amber" || value === "mist";
}

export function getThemeId() {
  return themeId;
}

export function readTheme(storage: { getItem(key: string): string | null } | null | undefined): ThemeId {
  const stored = storage?.getItem(THEME_KEY);
  return isThemeId(stored) ? stored : "dmg";
}

export function applyTheme(id: ThemeId, storage?: { setItem(key: string, value: string): void } | null) {
  const theme = THEMES[id] ?? THEMES.dmg;
  themeId = theme.id;
  INK = theme.ink;
  MID = theme.mid;
  SOFT = theme.soft;
  LCD = theme.lcd;
  storage?.setItem(THEME_KEY, theme.id);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = theme.id;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.lcd);
  }
  listeners.forEach((listener) => listener());
}

export function subscribeTheme(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function DMG() {
  return [INK, MID, SOFT, LCD] as const;
}

function lcdUnit(ctx: CanvasRenderingContext2D) {
  const transform = ctx.getTransform();
  const mag = Math.hypot(transform.a, transform.b);
  if (!mag || !Number.isFinite(mag)) return 1;
  return 1 / mag;
}

function snap(ctx: CanvasRenderingContext2D, css: number) {
  const unit = lcdUnit(ctx);
  return Math.max(unit, Math.round(css / unit) * unit);
}

/** Nearest-neighbor blit. `cell` is CSS pixels per sprite pixel. `.` is empty. */
export function blit(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  x: number,
  y: number,
  cell: number,
) {
  const size = snap(ctx, cell);
  for (let row = 0; row < rows.length; row += 1) {
    const line = rows[row];
    for (let col = 0; col < line.length; col += 1) {
      const color = shadeColor(line[col]);
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x + col * size, y + row * size, size, size);
    }
  }
}

/** Fit a sprite inside a square of `size` CSS pixels, centered on cx, cy. */
export function blitFit(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  cx: number,
  cy: number,
  size: number,
) {
  const height = rows.length || 1;
  const width = rows.reduce((max, row) => Math.max(max, row.length), 1);
  const cell = snap(ctx, size / Math.max(width, height));
  blit(ctx, rows, cx - (width * cell) / 2, cy - (height * cell) / 2, cell);
}

export function pixelSquare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  const side = snap(ctx, Math.max(2, size));
  ctx.fillStyle = color;
  ctx.fillRect(x - side / 2, y - side / 2, side, side);
}

export function pixelDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
) {
  const step = snap(ctx, Math.max(3, radius / 4));
  ctx.fillStyle = color;
  for (let y = -radius; y <= radius; y += step) {
    const span = Math.sqrt(Math.max(0, radius * radius - y * y));
    ctx.fillRect(cx - span, cy + y, span * 2, step);
  }
}
