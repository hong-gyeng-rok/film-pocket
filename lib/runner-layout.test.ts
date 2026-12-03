import assert from "node:assert/strict";
import test from "node:test";
import { runnerFrame, stepJump } from "./runner-layout";

test("the runner stays inside 360, 390 and 430 phone frames", () => {
  const sizes = [
    [360, 640],
    [390, 844],
    [430, 932],
    [360, 480],
    [932, 430],
  ];
  for (const [w, h] of sizes) {
    for (const lane of [0, 1, 2]) {
      const frame = runnerFrame(w, h, lane, 0);
      assert.ok(frame.left >= 0, `${w}x${h} lane ${lane} left`);
      assert.ok(frame.top >= 0, `${w}x${h} lane ${lane} top`);
      assert.ok(frame.left + frame.bodyW <= w, `${w}x${h} lane ${lane} right`);
      assert.ok(frame.foot <= h, `${w}x${h} lane ${lane} foot`);
    }
  }
});

test("a jump leaves the ground and lands again", () => {
  let jump = 0;
  let vy = 0;
  let peak = 0;
  for (let frame = 0; frame < 120; frame += 1) {
    const step = stepJump(jump, vy, 1 / 60, frame === 0);
    jump = step.jump;
    vy = step.vy;
    peak = Math.max(peak, jump);
  }
  assert.ok(peak > 80 && peak < 220, `peak ${peak}`);
  assert.equal(jump, 0);
  const stuck = runnerFrame(360, 640, 1, peak);
  assert.ok(stuck.top >= 0 && stuck.foot <= 640);
});
