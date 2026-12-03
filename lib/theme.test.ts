import assert from "node:assert/strict";
import test from "node:test";
import { INK, LCD, THEME_KEY, THEMES, applyTheme, readTheme, shadeColor } from "./dmg";

test("a theme choice round-trips through storage and updates the live palette", () => {
  const memory = new Map<string, string>();
  const storage = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value);
    },
  };
  assert.equal(readTheme(storage), "dmg");
  applyTheme("pocket", storage);
  assert.equal(readTheme(storage), "pocket");
  assert.equal(memory.get(THEME_KEY), "pocket");
  assert.equal(INK, THEMES.pocket.ink);
  assert.equal(shadeColor("1"), THEMES.pocket.ink);
  applyTheme("amber", storage);
  assert.equal(shadeColor("4"), THEMES.amber.lcd);
  assert.equal(LCD, THEMES.amber.lcd);
  applyTheme("dmg", storage);
  assert.equal(INK, THEMES.dmg.ink);
});
