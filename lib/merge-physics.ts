export type CircleBody = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  invMass: number;
  restitution: number;
  friction: number;
  level: number;
  px: number;
  py: number;
  age: number;
  sleep: number;
  asleep: boolean;
  squash: number;
  dead: boolean;
};

export type PhysicsWorld = {
  bodies: CircleBody[];
  gravity: number;
  left: number;
  right: number;
  floor: number;
  nextId: number;
};

const SLEEP_SPEED = 14;
const SLEEP_FRAMES = 10;

export function createWorld(width: number, height: number): PhysicsWorld {
  return {
    bodies: [],
    gravity: 1600,
    left: 12,
    right: width - 12,
    floor: height - 14,
    nextId: 1,
  };
}

export function resizeWorld(world: PhysicsWorld, width: number, height: number) {
  const prevFloor = world.floor;
  const prevRight = world.right;
  world.left = 12;
  world.right = Math.max(world.left + 40, width - 12);
  world.floor = height - 14;
  const deltaFloor = world.floor - prevFloor;
  if (Math.abs(deltaFloor) > 0.5 || Math.abs(world.right - prevRight) > 0.5) {
    for (const body of world.bodies) {
      if (body.dead) continue;
      body.y = Math.min(world.floor - body.r, Math.max(body.r, body.y + deltaFloor));
      body.py = body.y;
      body.x = Math.min(world.right - body.r, Math.max(world.left + body.r, body.x));
      body.px = body.x;
      wake(body);
    }
  }
}

export function addBody(
  world: PhysicsWorld,
  spec: { x: number; y: number; r: number; vx?: number; vy?: number; level?: number },
) {
  const radius = Math.max(8, spec.r);
  const mass = radius * radius;
  const body: CircleBody = {
    id: world.nextId,
    x: spec.x,
    y: spec.y,
    vx: spec.vx ?? 0,
    vy: spec.vy ?? 0,
    r: radius,
    invMass: 1 / mass,
    restitution: 0.06,
    friction: 0.55,
    level: spec.level ?? 0,
    px: spec.x,
    py: spec.y,
    age: 0,
    sleep: 0,
    asleep: false,
    squash: 0,
    dead: false,
  };
  world.nextId += 1;
  world.bodies.push(body);
  return body;
}

export function wake(body: CircleBody) {
  body.asleep = false;
  body.sleep = 0;
}

export function stepPhysics(world: PhysicsWorld, dt: number) {
  const live = world.bodies.filter((body) => !body.dead);
  const origins = live.map((body) => ({ x: body.x, y: body.y }));
  for (const body of live) {
    body.age += dt;
    body.squash *= 0.86;
    if (body.asleep) {
      body.px = body.x;
      body.py = body.y;
      continue;
    }
    body.vy += world.gravity * dt;
    const speed = Math.hypot(body.vx, body.vy);
    const cap = 980;
    if (speed > cap) {
      body.vx = (body.vx / speed) * cap;
      body.vy = (body.vy / speed) * cap;
    }
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.px = body.x;
    body.py = body.y;
  }

  for (let pass = 0; pass < 14; pass += 1) {
    for (const body of live) clampWall(world, body, false);
    for (let i = 0; i < live.length; i += 1) {
      for (let j = i + 1; j < live.length; j += 1) separate(live[i], live[j]);
    }
  }
  for (const body of live) {
    const corrX = body.x - body.px;
    const corrY = body.y - body.py;
    if (corrY < -0.15 && body.vy > 0) body.vy = 0;
    if (corrY > 0.15 && body.vy < 0) body.vy *= -body.restitution;
    if (corrX < -0.15 && body.vx > 0) body.vx = 0;
    if (corrX > 0.15 && body.vx < 0) body.vx = 0;
    if (Math.abs(corrX) + Math.abs(corrY) > 0.2 && Math.hypot(body.vx, body.vy) < 70) {
      body.vx *= 0.4;
      body.vy *= 0.4;
    }
  }
  for (let pass = 0; pass < 6; pass += 1) {
    for (let i = 0; i < live.length; i += 1) {
      for (let j = i + 1; j < live.length; j += 1) settleVelocity(live[i], live[j]);
    }
    for (const body of live) clampWall(world, body, true);
  }

  live.forEach((body, index) => {
    const moved = Math.hypot(body.x - origins[index].x, body.y - origins[index].y);
    const speed = Math.hypot(body.vx, body.vy);
    if (speed > 36 && moved < speed * dt * 0.4) {
      body.vx = 0;
      body.vy = 0;
    }
  });

  for (const body of live) {
    const speed = Math.hypot(body.vx, body.vy);
    if (speed < SLEEP_SPEED) {
      body.sleep += 1;
      if (body.sleep > SLEEP_FRAMES) body.asleep = true;
    } else if (!body.asleep) {
      body.sleep = 0;
    }
    if (body.asleep) {
      body.vx = 0;
      body.vy = 0;
    }
    if (!Number.isFinite(body.x) || !Number.isFinite(body.y) || !Number.isFinite(body.vx)) body.dead = true;
  }
}

function clampWall(world: PhysicsWorld, body: CircleBody, withVelocity: boolean) {
  const left = world.left + body.r;
  const right = world.right - body.r;
  const floor = world.floor - body.r;
  if (body.x < left) body.x = left;
  else if (body.x > right) body.x = right;
  if (body.y > floor) body.y = floor;
  if (!withVelocity) return;
  if (body.x <= left + 0.2 && body.vx < 0) body.vx = body.vx < -40 ? -body.vx * body.restitution : 0;
  if (body.x >= right - 0.2 && body.vx > 0) body.vx = body.vx > 40 ? -body.vx * body.restitution : 0;
  if (body.y >= floor - 0.2 && body.vy > 0) {
    if (body.vy > 48) {
      body.squash = Math.min(0.5, body.squash + body.vy / 1400);
      body.vy = -body.vy * body.restitution;
      wake(body);
    } else {
      body.vy = 0;
      body.vx *= 0.8;
      if (Math.abs(body.vx) < 8) body.vx = 0;
    }
  }
}

function separate(a: CircleBody, b: CircleBody) {
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  const min = a.r + b.r;
  let distSq = dx * dx + dy * dy;
  if (distSq >= min * min) return;
  let dist = Math.sqrt(distSq);
  if (dist < 1e-4) {
    dx = 0.05;
    dy = 0;
    dist = 0.05;
    distSq = dist * dist;
  }
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = min - dist;
  const inv = a.invMass + b.invMass;
  if (inv <= 0 || overlap <= 0) return;
  const share = overlap / inv;
  a.x -= nx * share * a.invMass;
  a.y -= ny * share * a.invMass;
  b.x += nx * share * b.invMass;
  b.y += ny * share * b.invMass;
  const velN = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (velN < -48) {
    const squash = Math.min(0.4, -velN / 1800);
    a.squash = Math.min(0.5, a.squash + squash);
    b.squash = Math.min(0.5, b.squash + squash);
    wake(a);
    wake(b);
  }
}

function settleVelocity(a: CircleBody, b: CircleBody) {
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  const min = a.r + b.r;
  let dist = Math.hypot(dx, dy);
  if (dist > min + 0.5) return;
  if (dist < 1e-4) {
    dx = 0.05;
    dy = 0;
    dist = 0.05;
  }
  const nx = dx / dist;
  const ny = dy / dist;
  const velN = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (velN >= 0) return;
  const inv = a.invMass + b.invMass;
  if (inv <= 0) return;
  const impact = -velN;
  const restitution = impact > 80 ? Math.min(a.restitution, b.restitution) : 0;
  const impulse = (-(1 + restitution) * velN) / inv;
  a.vx -= impulse * nx * a.invMass;
  a.vy -= impulse * ny * a.invMass;
  b.vx += impulse * nx * b.invMass;
  b.vy += impulse * ny * b.invMass;
  const tx = -ny;
  const ty = nx;
  const velT = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty;
  const friction = Math.min(0.9, (a.friction + b.friction) * 0.5);
  const tangent = Math.max(-friction * impulse, Math.min(friction * impulse, -velT / inv));
  a.vx -= tangent * tx * a.invMass;
  a.vy -= tangent * ty * a.invMass;
  b.vx += tangent * tx * b.invMass;
  b.vy += tangent * ty * b.invMass;
}

export function overlapAmount(a: CircleBody, b: CircleBody) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return a.r + b.r - Math.hypot(dx, dy);
}

export function findMergePair(bodies: CircleBody[], maxLevel: number) {
  let best: { i: number; j: number; overlap: number } | null = null;
  const live = bodies.filter((body) => !body.dead);
  for (let i = 0; i < live.length; i += 1) {
    for (let j = i + 1; j < live.length; j += 1) {
      const a = live[i];
      const b = live[j];
      if (a.level !== b.level || a.level >= maxLevel) continue;
      if (a.age < 0.18 || b.age < 0.18) continue;
      const overlap = overlapAmount(a, b);
      // stepPhysics separates circles before the merge check, so a real contact
      // rests near zero overlap instead of staying 0.5px deep. A fraction of a
      // pixel of daylight still counts as touching; a clear gap does not.
      if (overlap < -1) continue;
      if (!best || overlap > best.overlap) {
        best = { i: bodies.indexOf(a), j: bodies.indexOf(b), overlap };
      }
    }
  }
  return best;
}

export function measurePile(world: PhysicsWorld) {
  const live = world.bodies.filter((body) => !body.dead);
  let maxSpeed = 0;
  let maxOverlap = 0;
  let outside = 0;
  let nan = false;
  for (const body of live) {
    if (!Number.isFinite(body.x) || !Number.isFinite(body.y) || !Number.isFinite(body.vx)) nan = true;
    maxSpeed = Math.max(maxSpeed, Math.hypot(body.vx, body.vy));
    if (body.x < world.left + body.r - 1.5 || body.x > world.right - body.r + 1.5 || body.y > world.floor - body.r + 1.5) {
      outside += 1;
    }
  }
  for (let i = 0; i < live.length; i += 1) {
    for (let j = i + 1; j < live.length; j += 1) {
      maxOverlap = Math.max(maxOverlap, overlapAmount(live[i], live[j]));
    }
  }
  return { count: live.length, maxSpeed, maxOverlap, outside, nan };
}

export function stressPile(count = 70, seconds = 16) {
  const world = createWorld(360, 720);
  let spawned = 0;
  const steps = Math.round(seconds / (1 / 120));
  const spawnUntil = Math.round(seconds * 0.55 / (1 / 120));
  for (let step = 0; step < steps; step += 1) {
    if (step < spawnUntil && step % 14 === 0 && spawned < count) {
      addBody(world, {
        x: 36 + (spawned % 6) * 50,
        y: 30,
        r: 13 + (spawned % 5) * 3,
        vy: 15,
        level: spawned % 5,
      });
      spawned += 1;
    }
    stepPhysics(world, 1 / 120);
  }
  return { ...measurePile(world), asleep: world.bodies.filter((body) => body.asleep).length };
}
