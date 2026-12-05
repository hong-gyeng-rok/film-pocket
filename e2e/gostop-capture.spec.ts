import { expect, test, type Page } from "@playwright/test";

async function fit(page: Page) {
  return page.evaluate(() => {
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
    const root = document.scrollingElement;
    const stage = document.querySelector("[data-game]");
    const field = document.querySelector(".hwatu-floor");
    const hand = document.querySelector(".hwatu-hand");
    const footer = document.querySelector("[data-controls]");
    const fieldBox = field ? visible(field) : null;
    const handBox = hand ? visible(hand) : null;
    const footerBox = footer ? visible(footer) : null;
    return {
      doc: !!root && root.scrollWidth <= window.innerWidth + 1,
      stage: !!stage && stage.scrollWidth <= stage.clientWidth + 1,
      cover: !!fieldBox && !!footerBox && footerBox.height > 2 && (hits(fieldBox, footerBox) || (!!handBox && hits(handBox, footerBox))),
    };
  });
}

async function begin(page: Page, players: "맞고" | "세 명") {
  await page.goto("/games/gostop");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByTestId("start-card").getByRole("button", { name: "시작" }).tap();
  await page.getByRole("button", { name: players }).tap();
}

test.describe("go-stop captures stay in view", () => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 375, height: 667 },
  ]) {
    test(`three seats fit at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await begin(page, "세 명");
      const strips = page.getByTestId("capture-strip");
      await expect(strips).toHaveCount(3);
      await expect(strips.nth(0)).toContainText("나");
      await expect(strips.nth(1)).toContainText("맞은편");
      await expect(strips.nth(2)).toContainText("옆자리");
      for (let index = 0; index < 3; index += 1) {
        const text = await strips.nth(index).innerText();
        expect(text).toContain("광");
        expect(text).toContain("홍");
        expect(text).toContain("고도리");
        expect(text).toContain("피");
        expect(text).toContain("흔들·폭탄");
      }
      const layout = await fit(page);
      expect(layout.doc).toBe(true);
      expect(layout.stage).toBe(true);
      expect(layout.cover).toBe(false);
    });
  }
});

test("a matgo hand can reach a go or stop choice", async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let found = false;
  for (let deal = 0; deal < 12 && !found; deal += 1) {
    await begin(page, "맞고");
    for (let step = 0; step < 120 && !found; step += 1) {
      if (await page.getByTestId("decide-hint").count()) {
        found = true;
        break;
      }
      if (await page.getByRole("button", { name: "다음 판" }).count()) {
        await page.getByRole("button", { name: "다음 판" }).tap();
        continue;
      }
      const choice = page.getByTestId("field-choice");
      if (await choice.count()) {
        await choice.first().tap();
        continue;
      }
      const freeFlip = page.getByTestId("free-flip");
      if (await freeFlip.count()) {
        await freeFlip.tap();
        continue;
      }
      const card = page.locator("[data-testid=hand-card]:enabled").first();
      if (await card.count()) {
        await card.tap();
        continue;
      }
      await page.waitForTimeout(300);
    }
  }
  expect(found).toBe(true);
  const hint = page.getByTestId("decide-hint");
  await expect(hint).toContainText("나");
  await expect(hint).toContainText("맞은편");
  await expect(hint).toContainText("지금 스톱");
  await expect(page.getByRole("button", { name: "고" })).toBeVisible();
  await expect(page.getByRole("button", { name: "스톱" })).toBeVisible();
  const layout = await fit(page);
  expect(layout.doc).toBe(true);
  expect(layout.stage).toBe(true);
  expect(layout.cover).toBe(false);
  expect(errors).toEqual([]);
});
