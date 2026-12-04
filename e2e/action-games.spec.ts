import { expect, test } from "@playwright/test";

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

async function boot(page: import("@playwright/test").Page, slug: string) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("favicon")) errors.push(message.text());
  });
  await page.goto(`/games/${slug}`);
  await page.getByTestId("start-card").getByRole("button", { name: "시작" }).click();
  const fit = await page.evaluate(() => {
    const root = document.scrollingElement;
    const stage = document.querySelector("[data-game]");
    return {
      doc: !!root && root.scrollWidth <= window.innerWidth + 1,
      stage: !stage || stage.scrollWidth <= stage.clientWidth + 1,
    };
  });
  expect(fit.doc).toBe(true);
  expect(fit.stage).toBe(true);
  return errors;
}

async function pointers(page: import("@playwright/test").Page, left: { x: number; y: number }, right: { x: number; y: number }) {
  await page.evaluate(({ left, right }) => {
    const canvas = document.querySelector("canvas");
    if (!canvas) throw new Error("no canvas");
    const fire = (type: string, id: number, x: number, y: number) => {
      canvas.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: "touch", isPrimary: id === 1 }));
    };
    fire("pointerdown", 1, left.x, left.y);
    fire("pointermove", 1, left.x + 50, left.y);
    fire("pointerdown", 2, right.x, right.y);
    fire("pointermove", 2, right.x + 36, right.y);
  }, { left, right });
}

test("survivor accepts move and dash together", async ({ page }) => {
  const errors = await boot(page, "survivor");
  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  if (!box) throw new Error("no box");
  const before = Number(await canvas.getAttribute("data-px"));
  await pointers(page, { x: box.x + 70, y: box.y + box.height - 110 }, { x: box.x + box.width * 0.7, y: box.y + box.height * 0.78 });
  await page.waitForTimeout(400);
  const after = Number(await canvas.getAttribute("data-px"));
  expect(after).toBeGreaterThan(before);
  expect(await canvas.getAttribute("data-dash")).toBe("1");
  expect(errors).toEqual([]);
});

test("twinstick moves and fires together", async ({ page }) => {
  const errors = await boot(page, "twinstick");
  const canvas = page.locator("canvas");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("no box");
  const before = Number(await canvas.getAttribute("data-px"));
  await pointers(page, { x: box.x + 70, y: box.y + box.height * 0.62 }, { x: box.x + box.width * 0.62, y: box.y + box.height * 0.42 });
  await page.waitForTimeout(400);
  const after = Number(await canvas.getAttribute("data-px"));
  expect(after).toBeGreaterThan(before);
  expect(await canvas.getAttribute("data-firing")).toBe("1");
  expect(errors).toEqual([]);
});

test("quest moves and attacks together", async ({ page }) => {
  const errors = await boot(page, "quest");
  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  if (!box) throw new Error("no box");
  await page.waitForTimeout(200);
  const before = Number(await canvas.getAttribute("data-px"));
  await pointers(page, { x: box.x + 70, y: box.y + box.height - 120 }, { x: box.x + box.width * 0.84, y: box.y + box.height * 0.7 });
  await page.waitForTimeout(400);
  const after = Number(await canvas.getAttribute("data-px"));
  expect(after).toBeGreaterThan(before);
  expect(await canvas.getAttribute("data-attack")).toBe("1");
  expect(errors).toEqual([]);
});

test("scoundrel can be played to the end", async ({ page }) => {
  const errors = await boot(page, "scoundrel");
  await page.getByRole("button", { name: "입장" }).click();
  for (let step = 0; step < 80 && await page.getByRole("button", { name: "새 던전" }).count() === 0; step += 1) {
    const bare = page.getByRole("button", { name: /맨손/ }).first();
    const drink = page.getByRole("button", { name: /마시기|장착|버리기/ }).first();
    const avoid = page.getByRole("button", { name: "이 방 피하기" });
    if (await bare.isVisible().catch(() => false) && await bare.isEnabled()) await bare.click();
    else if (await drink.isVisible().catch(() => false) && await drink.isEnabled()) await drink.click();
    else if (await avoid.isEnabled()) await avoid.click();
    else break;
  }
  await expect(page.getByRole("button", { name: /새 던전/ })).toBeVisible();
  expect(errors).toEqual([]);
});
