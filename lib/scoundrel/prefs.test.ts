import assert from "node:assert/strict";
import test from "node:test";
import { scoundrelColorOn } from "./prefs";

test("color accents default on and follow a saved choice", () => {
  assert.equal(scoundrelColorOn(undefined), true);
  assert.equal(scoundrelColorOn(null), true);
  assert.equal(scoundrelColorOn({}), true);
  assert.equal(scoundrelColorOn({ color: false }), false);
  assert.equal(scoundrelColorOn({ color: true }), true);
});
