import assert from "node:assert/strict";
import test from "node:test";
import { addBody, createWorld, findMergePair, resizeWorld, stepPhysics, type PhysicsWorld } from "./merge-physics";

const MAX_LEVEL = 10;

function radiusOf(level: number) {
  return 15 + level * 8;
}

/** Same order as the game: separate first, then merge one touching pair. */
function stepGame(world: PhysicsWorld) {
  stepPhysics(world, 1 / 120);
  const pair = findMergePair(world.bodies, MAX_LEVEL);
  if (!pair) return false;
  const a = world.bodies[pair.i];
  const b = world.bodies[pair.j];
  const level = a.level + 1;
  const radius = radiusOf(level);
  const x = (a.x + b.x) / 2;
  const y = (a.y + b.y) / 2;
  a.dead = true;
  b.dead = true;
  const born = addBody(world, {
    x,
    y,
    r: radius,
    vx: (a.vx + b.vx) * 0.25,
    vy: Math.min(-30, (a.vy + b.vy) * 0.25),
    level,
  });
  born.age = 0.2;
  return true;
}

function live(world: PhysicsWorld) {
  return world.bodies.filter((body) => !body.dead);
}

function run(world: PhysicsWorld, steps = 700) {
  let merges = 0;
  for (let i = 0; i < steps; i += 1) {
    if (stepGame(world)) merges += 1;
  }
  return merges;
}

test("two resting fruits of the same tier become the next tier", () => {
  const world = createWorld(390, 700);
  addBody(world, { x: 180, y: 620, r: radiusOf(0), level: 0 });
  addBody(world, { x: 180, y: 180, r: radiusOf(0), vy: 80, level: 0 });
  const merges = run(world);
  const bodies = live(world);
  assert.equal(merges, 1);
  assert.equal(bodies.length, 1);
  assert.equal(bodies[0].level, 1);
});

test("a merge that lands on the same tier chains into the tier after that", () => {
  const world = createWorld(390, 700);
  addBody(world, { x: 180, y: 640, r: radiusOf(1), level: 1 });
  addBody(world, { x: 180, y: 80, r: radiusOf(0), vy: 40, level: 0 });
  addBody(world, { x: 180, y: 40, r: radiusOf(0), vy: 40, level: 0 });
  run(world, 900);
  const bodies = live(world);
  assert.equal(bodies.length, 1);
  assert.equal(bodies[0].level, 2);
});

test("the top tier does not merge, and different tiers do not merge", () => {
  const capped = createWorld(390, 700);
  addBody(capped, { x: 180, y: 620, r: radiusOf(MAX_LEVEL), level: MAX_LEVEL });
  addBody(capped, { x: 180, y: 200, r: radiusOf(MAX_LEVEL), vy: 60, level: MAX_LEVEL });
  assert.equal(run(capped), 0);
  assert.equal(live(capped).length, 2);

  const mixed = createWorld(390, 700);
  addBody(mixed, { x: 180, y: 620, r: radiusOf(0), level: 0 });
  addBody(mixed, { x: 180, y: 200, r: radiusOf(1), vy: 60, level: 1 });
  assert.equal(run(mixed), 0);
  assert.equal(live(mixed).length, 2);
});

test("a clear gap is not a contact", () => {
  const world = createWorld(390, 700);
  const left = addBody(world, { x: 70, y: 640, r: 24, level: 3 });
  const right = addBody(world, { x: 220, y: 640, r: 24, level: 3 });
  left.age = 1;
  right.age = 1;
  assert.equal(findMergePair(world.bodies, MAX_LEVEL), null);
});

test("resizing viewport height keeps resting fruits anchored to the floor", () => {
  const world = createWorld(390, 700);
  const fruit = addBody(world, { x: 180, y: 700 - 14 - 20, r: 20, level: 1 });
  const distBefore = world.floor - fruit.y;
  resizeWorld(world, 390, 620);
  assert.equal(world.floor - fruit.y, distBefore);
  resizeWorld(world, 390, 700);
  assert.equal(world.floor - fruit.y, distBefore);
});
