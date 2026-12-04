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

async function pointers(page: import("@playwright/test").Page, button: string) {
  await page.evaluate((button) => {
    const stick = document.querySelector("[data-stick]");
    const pad = document.querySelector(button);
    if (!stick || !pad) throw new Error("missing controls");
    const stickBox = stick.getBoundingClientRect();
    const padBox = pad.getBoundingClientRect();
    const fire = (type: string, id: number, x: number, y: number) => {
      const target = document.elementFromPoint(x, y) ?? stick;
      target.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: "touch", isPrimary: id === 1 }));
    };
    const sx = stickBox.left + stickBox.width / 2;
    const sy = stickBox.top + stickBox.height / 2;
    const bx = padBox.left + padBox.width / 2;
    const by = padBox.top + padBox.height / 2;
    fire("pointerdown", 1, sx, sy);
    fire("pointermove", 1, sx + 36, sy);
    fire("pointerdown", 2, bx, by);
    if (pad.hasAttribute("data-aim")) fire("pointermove", 2, bx + 36, by);
  }, button);
}

test("survivor accepts move and dash together", async ({ page }) => {
  const errors = await boot(page, "survivor");
  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  if (!box) throw new Error("no box");
  const before = Number(await canvas.getAttribute("data-px"));
  await pointers(page, "[data-btn='dash']");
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
  await pointers(page, "[data-aim]");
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
  await pointers(page, "[data-btn='attack']");
  await page.waitForTimeout(400);
  const after = Number(await canvas.getAttribute("data-px"));
  expect(after).toBeGreaterThan(before);
  expect(await canvas.getAttribute("data-attack")).toBe("1");
  expect(errors).toEqual([]);
});

test("scoundrel cards show a role before any color", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("favicon")) errors.push(message.text());
  });
  await page.goto("/games/scoundrel");
  const toggle = page.getByTestId("start-card").getByRole("button", { name: "색 강조 켜짐" });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("start-card").getByRole("button", { name: "시작" }).click();
  await expect(page.locator(".scoundrel")).toHaveAttribute("data-color", "1");
  const cards = page.getByRole("button", { name: /^(몬스터|무기|포션) / });
  await expect(cards).toHaveCount(4);
  const faces = await page.locator(".scoundrel-room .scoundrel-card").evaluateAll((nodes) => nodes.map((card) => ({
    role: card.getAttribute("data-role"),
    pattern: card.getAttribute("data-pattern"),
    accent: card.getAttribute("data-accent"),
  })));
  expect(faces).toHaveLength(4);
  for (const face of faces) {
    expect(face.pattern).toBe(face.role === "monster" ? "dark" : face.role === "weapon" ? "double" : "dotted");
    expect(face.accent).toBe(face.role === "monster" ? "red" : face.role === "weapon" ? "steel" : "green");
  }
  const fit = await page.evaluate(() => {
    const room = [...document.querySelectorAll(".scoundrel-room .scoundrel-card")];
    const stage = document.querySelector("[data-game]");
    const root = document.scrollingElement;
    return {
      doc: !!root && root.scrollWidth <= window.innerWidth + 1,
      wide: !!stage && stage.scrollWidth <= stage.clientWidth + 1,
      inside: room.length === 4 && room.every((card) => card.getBoundingClientRect().bottom < window.innerHeight),
    };
  });
  expect(fit.doc).toBe(true);
  expect(fit.wide).toBe(true);
  expect(fit.inside).toBe(true);
  await expect(page.getByTestId("scoundrel-weapon")).toContainText(/무기 없음|사슬 없음|마지막 몬스터/);
  await expect(page.getByRole("button", { name: "이 방 피하기. 4장을 덱 맨 아래로 보냅니다" })).toBeEnabled();
  const monster = page.getByRole("button", { name: /^몬스터 / });
  if (await monster.count()) {
    const hp = await page.getByTestId("scoundrel-hp").textContent();
    await monster.first().click();
    const action = page.getByTestId("scoundrel-action");
    await expect(action).toContainText("피해");
    await expect(action).toContainText("고르기 전에는 체력이 안 줄어요");
    expect(await page.getByTestId("scoundrel-hp").textContent()).toBe(hp);
    await page.getByRole("button", { name: "돌아가기" }).click();
  }
  const themes = ["dmg", "pocket", "amber", "mist"];
  for (const theme of themes) {
    const ratios = await page.evaluate((id) => {
      document.documentElement.dataset.theme = id;
      const lum = (value: string) => {
        const parts = value.match(/\d+(\.\d+)?/g)?.slice(0, 3).map(Number) ?? [0, 0, 0];
        const channel = (part: number) => {
          const scaled = part / 255;
          return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
        };
        const [r, g, b] = parts.map(channel);
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      return [...document.querySelectorAll(".scoundrel-room .scoundrel-card")].map((card) => {
        const style = getComputedStyle(card);
        const hi = Math.max(lum(style.color), lum(style.backgroundColor));
        const lo = Math.min(lum(style.color), lum(style.backgroundColor));
        return (hi + 0.05) / (lo + 0.05);
      });
    }, theme);
    expect(Math.min(...ratios)).toBeGreaterThan(4.5);
  }
  await page.getByRole("button", { name: "설명" }).click();
  await page.getByRole("button", { name: "색 강조 켜짐" }).click();
  await page.reload();
  await expect(page.getByTestId("start-card").getByRole("button", { name: "색 강조 꺼짐" })).toHaveAttribute("aria-pressed", "false");
  await page.getByTestId("start-card").getByRole("button", { name: "시작" }).click();
  await expect(page.locator(".scoundrel")).toHaveAttribute("data-color", "0");
  await expect(page.locator(".scoundrel-room .scoundrel-card[data-accent=off]")).toHaveCount(4);
  const mono = await page.locator(".scoundrel-room .scoundrel-card").evaluateAll((nodes) => nodes.map((card) => card.getAttribute("data-pattern")));
  expect(mono.every((pattern) => pattern === "dark" || pattern === "double" || pattern === "dotted")).toBe(true);
  expect(errors).toEqual([]);
});

test("scoundrel can be played to the end", async ({ page }) => {
  const errors = await boot(page, "scoundrel");
  for (let step = 0; step < 120 && await page.getByRole("button", { name: /새 던전/ }).count() === 0; step += 1) {
    const bare = page.getByRole("button", { name: /^맨손/ });
    const other = page.getByRole("button", { name: /장착하기|마시기|버리기/ });
    const card = page.getByRole("button", { name: /^(몬스터|무기|포션) / });
    if (await bare.count() && await bare.first().isEnabled()) await bare.first().click();
    else if (await other.count() && await other.first().isEnabled()) await other.first().click();
    else if (await card.count()) await card.first().click();
    else {
      const avoid = page.getByRole("button", { name: /이 방 피하기/ });
      if (await avoid.isEnabled()) await avoid.click();
      else break;
    }
  }
  await expect(page.getByRole("button", { name: /새 던전/ })).toBeVisible();
  expect(errors).toEqual([]);
});
