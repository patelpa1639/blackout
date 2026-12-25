import { test, expect } from "@playwright/test";
import { testBoth } from "../lab/calls";
import { choices, turns } from "../game/calls";

test("changing one clue reruns both actions locally and never advances the scored order", async ({
  page,
  context,
}) => {
  const requests: string[] = [];
  await page.goto("./#start/beacon");
  await page.getByRole("button", { name: "Charge again", exact: true }).click();
  await expect(page.locator(".call-clue")).toBeVisible();
  await context.setOffline(true);
  page.on("request", (r) => {
    if (!/\.(?:webp|woff2)$/.test(r.url())) requests.push(r.url());
  });
  for (const turn of turns) {
    if (turn !== 0) {
      await page.locator(".call-choice").first().press("Enter");
      await expect(page.locator(".call-clue")).toBeVisible();
    }
    const a = await testBoth(0, turn);
    const b = await testBoth(1 << turn, turn);
    await page.locator(".call-choice").nth(a.success).press("Enter");
    const control = page.getByRole("button", { name: "What if?" });
    await expect(control).toBeVisible();
    const original = await page.locator(".outcome-tickets").innerText();
    const saved = () =>
      page.evaluate(() => sessionStorage.getItem("blackout:v2:calls"));
    const prior = await saved();
    await control.click();
    const sheet = page.getByRole("dialog");
    const cards = sheet.locator(".experiment-case");
    const options = sheet.locator(".experiment-switches button");
    await expect(cards).toHaveCount(2);
    await expect(options.nth(a.success)).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(cards.nth(0)).toContainText(a.clue.detail);
    await expect(cards.nth(1)).toContainText(b.clue.detail);
    for (const fix of choices) {
      await options.nth(fix).click();
      await expect(cards.first().locator("strong")).toHaveText(
        a.results[fix].value,
      );
      await expect(cards.last().locator("strong")).toHaveText(
        b.results[fix].value,
      );
      await expect(cards.nth(fix === a.success ? 0 : 1)).toHaveClass(/success/);
      await expect(sheet.locator(".experiment-echo")).toHaveCount(2);
    }
    if (turn === 0) {
      await options.nth(2).click();
      await expect(cards.first().locator("strong")).toHaveText("$12.99");
      await expect(cards.last().locator("strong")).toHaveText("$0.00");
      await expect(sheet.locator(".experiment-echo")).toHaveCount(0);
      await sheet.getByText("Compare requests").click();
      await expect(
        sheet
          .locator(".test-exchange summary")
          .filter({ hasText: "POST /payments" }),
      ).toHaveCount(3);
      await expect(sheet.getByText("409", { exact: true })).toBeVisible();
    } else await expect(options).toHaveCount(2);
    await sheet.getByRole("button", { name: "Back to your order" }).click();
    await expect(control).toBeFocused();
    expect(await page.locator(".outcome-tickets").innerText()).toBe(original);
    expect(await saved()).toBe(prior);
    await page.locator(".reveal-actions .primary").press("Enter");
  }
  await expect(page.locator(".final-pair > div").first()).toContainText("3/3");
  expect(requests).toEqual([]);
});

test("both bills and the way back fit on a small projector or phone", async ({
  page,
}) => {
  await page.goto("./#start/beacon");
  await page.getByRole("button", { name: "Charge again", exact: true }).click();
  await expect(page.locator(".call-clue")).toBeVisible();
  await page.locator(".call-choice").first().press("Enter");
  await page.getByRole("button", { name: "What if?" }).click();
  const sheet = page.getByRole("dialog");
  const controls = sheet.locator(".experiment-switches button");
  await expect(controls).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  for (const position of [0, 1, 2]) {
    await controls.nth(position).press("Enter");
    for (const [width, height] of [
      [1280, 720],
      [800, 600],
      [390, 844],
      [375, 667],
    ]) {
      await page.setViewportSize({ width, height });
      const size = await sheet.evaluate((panel) => {
        const values = Array.from(
          panel.querySelectorAll(".experiment-case strong"),
          (node) => node.getBoundingClientRect().top,
        );
        const back = panel.querySelector(".return-experiment")!;
        return {
          aligned: Math.abs(values[0] - values[1]),
          overflow: panel.scrollWidth - panel.clientWidth,
          clipped:
            back.getBoundingClientRect().bottom -
            panel.getBoundingClientRect().bottom,
        };
      });
      expect(size.aligned, width + "px totals").toBeLessThan(1);
      expect(size.overflow, width + "px scroll").toBe(0);
      expect(size.clipped, width + "px button").toBeLessThanOrEqual(1);
    }
  }
});
