import { expect, test } from "@playwright/test";
import { GAMES } from "../lib/catalog";

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

for (const game of GAMES) {
  test(`${game.slug} still receives a tap`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`/games/${game.slug}`);
    const card = page.getByTestId("start-card");
    const start = card.getByRole("button", { name: "시작" });
    if (await start.count()) await start.tap();
    else await card.getByRole("button").first().tap();
    await page.waitForTimeout(200);
    const hit = await page.evaluate(() => {
      const slot = document.querySelector(".play-slot");
      if (!slot) return { ok: false, why: "no slot" };
      const box = slot.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      const top = document.elementFromPoint(x, y);
      const controls = document.querySelector("[data-controls]");
      const controlsBox = controls?.getBoundingClientRect();
      const covered = !!controlsBox && controlsBox.height > 2 && controlsBox.top < box.bottom - 1 && controlsBox.bottom > box.top + 1;
      return {
        ok: !!top && (top === slot || slot.contains(top)) && !covered && !document.querySelector("[data-testid=start-card]"),
        top: top ? `${top.tagName}.${String(top.className).slice(0, 40)}` : "null",
        covered,
      };
    });
    expect(hit.ok, hit.top).toBe(true);
    expect(errors).toEqual([]);
  });
}
