/** Upward speed and gravity. Jump height is pixels above the ground. */
const JUMP_SPEED = 720;
const GRAVITY = 1800;

export function stepJump(jump: number, vy: number, dt: number, takeoff: boolean) {
  let velocity = takeoff && jump <= 0 ? JUMP_SPEED : vy;
  velocity -= GRAVITY * dt;
  const next = Math.max(0, jump + velocity * dt);
  if (next <= 0) velocity = 0;
  return { jump: next, vy: velocity };
}

/** Keep the three-lane runner inside the canvas on short and narrow phones. */

export function runnerFrame(w: number, h: number, lane: number, jump: number) {
  const margin = 16;
  const gap = 6;
  const laneW = Math.max(36, (w - margin * 2 - gap * 2) / 3);
  const bodyW = Math.min(26, laneW - 8);
  const bodyH = 32;
  const ground = Math.min(h * 0.68, h - bodyH - 28);
  const center = margin + lane * (laneW + gap) + laneW / 2;
  const left = Math.max(margin, Math.min(w - margin - bodyW, center - bodyW / 2));
  const foot = Math.max(bodyH + 12, Math.min(ground, h - 16) - Math.max(0, jump));
  const top = foot - bodyH;
  return {
    laneW,
    gap,
    margin,
    bodyW,
    bodyH,
    left,
    top,
    foot,
    center: left + bodyW / 2,
    laneLeft: (index: number) => margin + index * (laneW + gap),
  };
}
