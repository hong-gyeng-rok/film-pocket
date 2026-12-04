import { expect, test, type Page } from "@playwright/test";

async function openGame(page: Page, slug: string) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (text.includes("favicon")) return;
    errors.push(text);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/games/${slug}`);
  await page.getByTestId("start-card").getByRole("button", { name: "시작" }).click();
  return errors;
}

test("mines size is chosen on the start card", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/games/mines");
  await expect(page.getByTestId("start-card").getByRole("button", { name: /초급/ })).toBeVisible();
  await page.getByTestId("start-card").getByRole("button", { name: /초급/ }).click();
  await expect(page.getByTestId("start-card")).toHaveCount(0);
});

test("blackjack stands a hand", async ({ page }) => {
  const errors = await openGame(page, "blackjack");
  await page.getByRole("button", { name: "혼자" }).click();
  await page.getByRole("button", { name: "딜" }).click();
  const stand = page.getByRole("button", { name: "스탠드" });
  const done = page.getByText(/딜러|칩/);
  if (await stand.isVisible().catch(() => false)) await stand.click();
  await expect(done.first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("go-stop plays until the hand is settled", async ({ page }) => {
  const errors = await openGame(page, "gostop");
  await page.getByRole("button", { name: "맞고" }).click();
  for (let step = 0; step < 40; step += 1) {
    if (await page.getByRole("button", { name: "스톱" }).isVisible().catch(() => false)) {
      await page.getByRole("button", { name: "스톱" }).click();
      break;
    }
    if (await page.getByRole("button", { name: "다음 판" }).isVisible().catch(() => false)) break;
    const choice = page.getByTestId("field-choice").first();
    if (await choice.isVisible().catch(() => false)) {
      await choice.click();
      continue;
    }
    const card = page.getByTestId("hand-card").first();
    if (await card.isVisible().catch(() => false)) {
      await card.click();
      continue;
    }
    break;
  }
  await expect(page.locator("p.panel").filter({ hasText: /정산|점수를 낸 사람이 없습니다/ })).toBeVisible();
  expect(errors).toEqual([]);
});
