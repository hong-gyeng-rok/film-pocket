import { expect, test, type Page } from "@playwright/test";

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

async function fits(page: Page) {
  return page.evaluate(() => {
    const root = document.scrollingElement;
    const stage = document.querySelector("[data-game]");
    const docOk = !!root && root.scrollWidth <= window.innerWidth + 1;
    const stageOk = !stage || stage.scrollWidth <= stage.clientWidth + 1;
    return { docOk, stageOk, doc: root?.scrollWidth ?? 0, inner: window.innerWidth, stage: stage?.scrollWidth ?? 0, client: stage?.clientWidth ?? 0 };
  });
}

test("gostop hand wraps with no horizontal scroll", async ({ page }) => {
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/games/gostop");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.getByTestId("start-card").getByRole("button", { name: "시작" }).click();
    await page.getByRole("button", { name: "맞고" }).click();
    const cards = page.getByTestId("hand-card");
    await expect(cards).toHaveCount(10);
    const rows = await cards.evaluateAll((nodes) => new Set(nodes.map((node) => Math.round(node.getBoundingClientRect().top))).size);
    expect(rows).toBeGreaterThan(1);
    const box = await fits(page);
    expect(box.docOk, JSON.stringify(box)).toBe(true);
    expect(box.stageOk, JSON.stringify(box)).toBe(true);
  }
});

test("seven hands stay inside the screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/games/seven");
  await page.getByTestId("start-card").getByRole("button", { name: "시작" }).click();
  await page.getByRole("button", { name: "상대 3" }).click();
  await page.getByRole("button", { name: "딜" }).click();
  await page.locator("[data-testid=stud-card-0]").click();
  await page.locator("[data-testid=stud-card-0]").click();
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem("film-pocket-v1") || "{}");
    const table = save.blobs.seven;
    for (const seat of table.seats) {
      while (seat.cards.length < 7) {
        const last = seat.cards[seat.cards.length - 1];
        seat.cards.push({ r: 2 + (seat.cards.length % 13), s: seat.cards.length % 4, up: seat.cards.length < 6 });
        void last;
      }
    }
    localStorage.setItem("film-pocket-v1", JSON.stringify(save));
  });
  await page.reload();
  await page.getByTestId("start-card").getByRole("button", { name: "시작" }).click();
  await expect(page.locator(".card-row").first().locator(".pk-card")).toHaveCount(7);
  await expect(page.locator(".card-row").last().locator(".pk-card")).toHaveCount(7);
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    const box = await fits(page);
    expect(box.docOk, JSON.stringify(box)).toBe(true);
    expect(box.stageOk, JSON.stringify(box)).toBe(true);
  }
});

async function boardOf(page: Page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem("film-pocket-v1");
    const blob = raw ? JSON.parse(raw).blobs?.mines : null;
    const board = blob?.board ?? [];
    return {
      open: board.filter((cell: { open: boolean }) => cell.open).length,
      flags: board.filter((cell: { flag: boolean }) => cell.flag).length,
      minedOpen: board.filter((cell: { open: boolean; mine: boolean }) => cell.open && cell.mine).length,
    };
  });
}

async function tapCanvas(page: Page, kind: "touch" | "mouse", at?: { x: number; y: number }) {
  const canvas = page.locator("canvas");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("no canvas");
  const x = at?.x ?? box.x + 36;
  const y = at?.y ?? box.y + 48;
  if (kind === "touch") await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await page.waitForTimeout(300);
}

async function closedCellPoint(page: Page) {
  const point = await page.evaluate(() => {
    const blob = JSON.parse(localStorage.getItem("film-pocket-v1") || "{}").blobs?.mines;
    const board = blob?.board ?? [];
    const index = board.findIndex((cell: { open: boolean; flag: boolean }) => !cell.open && !cell.flag);
    if (index < 0) return null;
    const col = index % blob.cols;
    const row = Math.floor(index / blob.cols);
    return {
      x: col * blob.zoom + blob.zoom / 2 - blob.panX,
      y: row * blob.zoom + blob.zoom / 2 - blob.panY,
    };
  });
  const box = await page.locator("canvas").boundingBox();
  if (!point || !box) throw new Error("no closed cell");
  return { x: box.x + point.x, y: box.y + point.y };
}

test("mines cells reveal on touch and click for every size", async ({ page }) => {
  const presets = ["초급", "중급", "고급", "대형"];
  for (const name of presets) {
    await page.context().clearCookies();
    await page.goto("/games/mines");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.getByTestId("start-card").getByRole("button", { name: new RegExp(name) }).click();
    await expect(page.locator("canvas")).toBeVisible();
    await tapCanvas(page, "touch");
    const touch = await boardOf(page);
    expect(touch.open, name).toBeGreaterThan(0);
    expect(touch.minedOpen, name).toBe(0);
    await expect(page.getByRole("heading", { name: "지뢰예요" })).toHaveCount(0);
  }

  await page.evaluate(() => localStorage.clear());
  await page.goto("/games/mines");
  await page.getByLabel("가로").fill("12");
  await page.getByLabel("세로").fill("12");
  await page.getByLabel("지뢰").fill("20");
  await page.getByRole("button", { name: "이 크기로" }).click();
  await tapCanvas(page, "mouse");
  const custom = await boardOf(page);
  expect(custom.open).toBeGreaterThan(0);
  expect(custom.minedOpen).toBe(0);

  const flagPoint = await closedCellPoint(page);
  await page.getByRole("button", { name: "열기" }).click();
  await tapCanvas(page, "touch", flagPoint);
  const flagged = await boardOf(page);
  expect(flagged.flags).toBeGreaterThan(0);

  const holdPoint = await closedCellPoint(page);
  await page.mouse.move(holdPoint.x, holdPoint.y);
  await page.mouse.down();
  await page.waitForTimeout(520);
  await page.mouse.up();
  await page.waitForTimeout(200);
  const held = await boardOf(page);
  expect(held.flags).toBeGreaterThan(flagged.flags);
});
