import { expect, test } from "@playwright/test";

test("the daily link opens one dated mystery and assembles a crew before racing", async ({
  page,
}) => {
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("./#menu");
  await click("Daily outage");
  await expect(page).toHaveURL(/#daily$/);
  await expect(page.locator(".intro .eyebrow")).toContainText("Daily outage");
  const title = await page.locator(".intro p b").innerText();
  await page.reload();
  await expect(page.locator(".intro p b")).toHaveText(title);
  await click("Standings");
  await expect(page.getByRole("dialog")).toContainText("midnight UTC");
  await expect(page.getByRole("dialog")).toContainText(title);
  await click("Close dialog");
  await click("Play together");
  await expect(page.locator(".assembly")).toContainText(title);
  await expect(page.locator(".stats")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Start together" }),
  ).toBeEnabled();
});

test("the daily control stays within the smallest supported home screens", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("blackout:v2:best:checkout", "12345"),
  );
  await page.goto("./#menu");
  const daily = page.getByRole("button", { name: "Daily outage" });
  await daily.waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [754, 350],
    [740, 400],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(daily, width + " by " + height).toBeInViewport({
      ratio: 0.99,
    });
    const b = await daily.boundingBox();
    expect(b!.y + b!.height).toBeLessThanOrEqual(height + 0.5);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
});
