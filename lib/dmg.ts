/** Original Game Boy DMG green. Keep these four hex values in sync with app/globals.css. */
export const INK = "#0F380F";
export const MID = "#306230";
export const SOFT = "#8BAC0F";
export const LCD = "#9BBC0F";

export const DMG = [INK, MID, SOFT, LCD] as const;

const SHADE: Record<string, string> = {
  "1": INK,
  "2": MID,
  "3": SOFT,
  "4": LCD,
};

/** CSS pixels per internal LCD pixel, including rotation. */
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
      const color = SHADE[line[col]];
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

/** Chunk of the LCD. Particles and balls use this instead of arcs. */
export function pixelSquare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  const s = snap(ctx, Math.max(2, size));
  ctx.fillStyle = color;
  ctx.fillRect(x - s / 2, y - s / 2, s, s);
}

/** Disc made of aligned squares, so it stays a sprite even before the LCD scale. */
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
