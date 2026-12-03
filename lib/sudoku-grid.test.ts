import assert from "node:assert/strict";
import test from "node:test";
import { sudokuBoxClass } from "./sudoku-grid";

test("box edges are marked apart from the thin cell grid", () => {
  assert.equal(sudokuBoxClass(0).includes("sudo-l"), true);
  assert.equal(sudokuBoxClass(0).includes("sudo-t"), true);
  assert.equal(sudokuBoxClass(2).includes("sudo-r"), true);
  assert.equal(sudokuBoxClass(20).includes("sudo-r"), true);
  assert.equal(sudokuBoxClass(20).includes("sudo-b"), true);
  assert.equal(sudokuBoxClass(4).includes("sudo-r"), false);
  assert.equal(sudokuBoxClass(10).includes("sudo-b"), false);
});
