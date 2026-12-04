import { expect, test, type Page } from "@playwright/test";

async function startRun(page: Page) {
  await page.goto("/games/battler");
  await page.getByTestId("start-card").getByRole("button", { name: "시작" }).tap();
  await page.getByRole("button", { name: "원정을 시작한다" }).tap();
  await page.locator("button.choice").first().tap();
}

async function slideTap(page: Page, x: number, y: number) {
  const session = await page.context().newCDPSession(page);
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
  await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + 18, y: y + 4, id: 1 }] });
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await session.detach();
}

async function tapCard(page: Page, locator: ReturnType<Page["locator"]>) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error("card is not on screen");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const hit = await page.evaluate(({ x, y }) => {
    const top = document.elementFromPoint(x, y);
    const card = top?.closest(".gb-card");
    return { tag: top?.tagName ?? "null", card: !!card };
  }, { x, y });
  expect(hit.card).toBe(true);
  await slideTap(page, x, y);
}

test.describe("카드원정 combat is played with taps", () => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 375, height: 667 },
  ]) {
    test(`win a fight and reach the next node at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await startRun(page);
      for (let turn = 0; turn < 24 && await page.getByRole("heading", { name: "전리품" }).count() === 0; turn += 1) {
        if (await page.getByRole("heading", { name: "쓰러졌어요" }).count()) break;
        for (let step = 0; step < 8; step += 1) {
          if (await page.getByText("고른 카드를 쓸 적을 누르세요").count()) {
            const enemy = page.locator("[data-enemy]").first();
            await enemy.scrollIntoViewIfNeeded();
            const box = await enemy.boundingBox();
            if (!box) break;
            const x = box.x + box.width / 2;
            const y = box.y + box.height / 2;
            const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("[data-enemy]") != null, { x, y });
            expect(hit).toBe(true);
            await page.touchscreen.tap(x, y);
            continue;
          }
          const energy = Number(((await page.locator("body").innerText()).match(/에너지 (\d+)/) ?? [])[1] ?? 0);
          if (!energy) break;
          const cards = page.locator(".gb-card:not([disabled])");
          const count = await cards.count();
          if (!count) break;
          let chosen = cards.first();
          for (let index = 0; index < count; index += 1) {
            const text = await cards.nth(index).innerText();
            if (text.includes("공격") || text.includes("피해")) {
              chosen = cards.nth(index);
              break;
            }
          }
          const before = energy;
          await tapCard(page, chosen);
          await page.waitForTimeout(80);
          const after = Number(((await page.locator("body").innerText()).match(/에너지 (\d+)/) ?? [])[1] ?? before);
          if (after === before && await page.getByText("고른 카드를 쓸 적을 누르세요").count() === 0) break;
        }
        if (await page.getByRole("heading", { name: "전리품" }).count()) break;
        const end = page.getByRole("button", { name: "턴 종료" });
        if (await end.count() === 0) break;
        const endBox = await end.boundingBox();
        if (!endBox) break;
        const ex = endBox.x + endBox.width / 2;
        const ey = endBox.y + endBox.height / 2;
        const endHit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.textContent?.includes("턴 종료") ?? false, { x: ex, y: ey });
        expect(endHit).toBe(true);
        await page.touchscreen.tap(ex, ey);
        await page.waitForTimeout(120);
      }
      await expect(page.getByRole("heading", { name: "전리품" })).toBeVisible();
      await page.locator("button.choice").first().tap();
      if (await page.getByRole("heading", { name: "전리품" }).count()) {
        await page.getByRole("button", { name: "그냥 지나간다" }).tap();
      }
      await expect(page.getByRole("heading", { name: "다음 갈림길" })).toBeVisible();
      const next = page.locator("button.choice").first();
      const nextLabel = await next.innerText();
      await next.tap();
      await expect(page.getByText("1막 · 1층")).toBeVisible();
      expect(nextLabel.length).toBeGreaterThan(0);
      expect(await page.locator("body").innerText()).not.toMatch(/체력 -/);
      expect(errors).toEqual([]);
    });
  }
});

test("a run can be lost by passing turns", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startRun(page);
  for (let turn = 0; turn < 30 && await page.getByRole("heading", { name: "쓰러졌어요" }).count() === 0; turn += 1) {
    await page.getByRole("button", { name: "턴 종료" }).tap();
    await page.waitForTimeout(80);
  }
  await expect(page.getByRole("heading", { name: "쓰러졌어요" })).toBeVisible();
  expect(await page.locator("body").innerText()).not.toMatch(/체력 -/);
});
