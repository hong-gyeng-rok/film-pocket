import assert from "node:assert/strict";
import test from "node:test";
import { clampMineSpec, makeBoard, safePocketClear } from "./mines";

test("the first click and its neighbors are clear", () => {
  const spec = { cols: 9, rows: 9, mines: 10 };
  for (const safe of [0, 40, 80]) {
    const board = makeBoard(spec, safe, () => 0.3);
    assert.equal(board.filter((cell) => cell.mine).length, 10);
    assert.equal(safePocketClear(board, safe, spec.cols, spec.rows), true);
  }
});

test("a 50 by 50 board keeps about 450 mines and a safe start", () => {
  const spec = clampMineSpec(50, 50, 450);
  const board = makeBoard(spec, 0, () => 0.77);
  assert.equal(spec.cols, 50);
  assert.equal(spec.rows, 50);
  assert.equal(board.filter((cell) => cell.mine).length, 450);
  assert.equal(safePocketClear(board, 0, 50, 50), true);
});

test("custom sizes stay inside the phone-sized limits", () => {
  assert.deepEqual(clampMineSpec(80, 2, 9000), { cols: 50, rows: 5, mines: 241 });
});
