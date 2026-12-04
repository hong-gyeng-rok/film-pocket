import { expect, test } from "@playwright/test";
import { GAMES } from "../lib/catalog";

const viewports = [
  { width: 390, height: 844 },
  { width: 375, height: 667 },
];

for (const viewport of viewports) {
  test.describe(`play field stays clear at ${viewport.width}x${viewport.height}`, () => {
    test.use({ hasTouch: true, viewport });

    for (const game of GAMES) {
      test(game.slug, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("console", (message) => {
          if (message.type() === "error" && !message.text().includes("favicon")) errors.push(message.text());
        });
        await page.goto(`/games/${game.slug}`);
        const card = page.getByTestId("start-card");
        const start = card.getByRole("button", { name: "시작" });
        if (await start.count()) await start.click();
        else await card.getByRole("button").first().click();
        await page.waitForTimeout(250);
        const result = await page.evaluate(() => {
          const visible = (el: Element) => {
            let rect = el.getBoundingClientRect();
            let parent = el.parentElement;
            while (parent) {
              const style = getComputedStyle(parent);
              const clips = ["auto", "hidden", "clip", "scroll"].includes(style.overflowX) || ["auto", "hidden", "clip", "scroll"].includes(style.overflowY);
              if (clips) {
                const clip = parent.getBoundingClientRect();
                const left = Math.max(rect.left, clip.left);
                const top = Math.max(rect.top, clip.top);
                const right = Math.min(rect.right, clip.right);
                const bottom = Math.min(rect.bottom, clip.bottom);
                rect = new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
              }
              parent = parent.parentElement;
            }
            return rect;
          };
          const hits = (a: DOMRect, b: DOMRect) => a.width > 1 && a.height > 1 && b.width > 1 && b.height > 1
            && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
          const field = document.querySelector("canvas.game-canvas") || document.querySelector("[data-play]") || document.querySelector(".play-slot");
          const overlaps: string[] = [];
          if (field) {
            const fieldBox = visible(field);
            const chrome = [...document.querySelectorAll(".play-hint, .play-bar button, .play-bar a, [data-controls] button, [data-stick], [data-aim], [data-hud], [data-overlay]")];
            for (const el of chrome) {
              if (el === field || field.contains(el)) continue;
              if (hits(visible(el), fieldBox)) {
                const label = el.getAttribute("aria-label") || el.getAttribute("data-btn") || el.getAttribute("data-hud") || el.className || el.textContent || el.tagName;
                overlaps.push(String(label).trim().slice(0, 40));
              }
            }
          }
          const root = document.scrollingElement;
          const stage = document.querySelector("[data-game]");
          return {
            overlaps,
            doc: !!root && root.scrollWidth <= window.innerWidth + 1,
            stage: !stage || stage.scrollWidth <= stage.clientWidth + 1,
            tall: !stage || stage.scrollHeight <= stage.clientHeight + 1,
          };
        });
        expect(result.overlaps).toEqual([]);
        expect(result.doc).toBe(true);
        expect(result.stage).toBe(true);
        if (game.slug === "quest" || game.slug === "survivor" || game.slug === "twinstick") expect(result.tall).toBe(true);
        expect(errors).toEqual([]);
      });
    }
  });
}

test.describe("two thumbs still work below the board", () => {
  for (const viewport of viewports) {
    test(`quest attack at ${viewport.width}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/games/quest");
      await page.getByTestId("start-card").getByRole("button", { name: "시작" }).click();
      await page.waitForTimeout(200);
      const canvas = page.locator("canvas");
      const before = Number(await canvas.getAttribute("data-px"));
      await page.evaluate(() => {
        const stick = document.querySelector("[data-stick]");
        const pad = document.querySelector("[data-btn='attack']");
        if (!stick || !pad) throw new Error("missing controls");
        const fire = (type: string, id: number, el: Element) => {
          const box = el.getBoundingClientRect();
          el.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: box.left + box.width / 2, clientY: box.top + box.height / 2, bubbles: true, pointerType: "touch" }));
        };
        fire("pointerdown", 1, stick);
        const box = stick.getBoundingClientRect();
        stick.dispatchEvent(new PointerEvent("pointermove", { pointerId: 1, clientX: box.left + box.width / 2 + 30, clientY: box.top + box.height / 2, bubbles: true, pointerType: "touch" }));
        fire("pointerdown", 2, pad);
      });
      await page.waitForTimeout(300);
      expect(Number(await canvas.getAttribute("data-px"))).toBeGreaterThan(before);
      expect(await canvas.getAttribute("data-attack")).toBe("1");
    });
  }
});
