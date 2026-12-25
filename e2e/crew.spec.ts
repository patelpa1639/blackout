import { test, expect, type Page } from "@playwright/test";
const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();

test("a host and a guest can signal readiness, reload and start the same recorded race", async ({
  page,
  context,
}) => {
  await page.goto("./?utm_source=sample#menu");
  await press(page, "Play together");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Race Echo" })
    .click();
  await page.locator(".mission-row").nth(4).click();
  await expect(page.locator(".assembly")).toContainText("Race Echo");
  await expect(page.locator(".assembly")).toContainText("Kite (you)");
  await expect(page.locator(".stats,.pin")).toHaveCount(0);
  await page.keyboard.press("2");
  await page.keyboard.press("v");
  await expect(page.locator("dialog,.reading")).toHaveCount(0);
  const invite = page.getByRole("link", {
    name: "Open a second seat in a new tab",
  });
  const href = await invite.getAttribute("href");
  expect(href).toMatch(/#room\/[a-z0-9]+\?echo$/);
  expect(href).not.toContain("utm_source");
  const [guest] = await Promise.all([
    context.waitForEvent("page"),
    invite.click(),
  ]);
  await expect(guest.locator(".assembly")).toContainText("Fox (you)");
  await expect(
    guest.getByRole("button", { name: "Start together" }),
  ).toHaveCount(0);
  await press(guest, "I’m ready");
  const fox = page.locator(".crew-grid > div").nth(1);
  await expect(fox).toContainText("Ready");
  await guest.reload();
  await expect(guest.locator(".assembly")).toContainText("Fox (you)");
  await press(guest, "Ready · Undo");
  await expect(fox).toContainText("Joined");
  await press(guest, "I’m ready");
  await page.reload();
  await expect(fox).toContainText("Ready");
  await expect(
    page.getByRole("button", { name: "Start together" }),
  ).toBeEnabled();
  await press(page, "Start together");
  for (const screen of [page, guest]) {
    await expect(screen.locator(".first-look")).toBeVisible();
    await expect(screen.locator(".race-bar")).toContainText("Echo");
  }
  await guest.locator("[data-node=database]").click();
  await expect(page.locator("[data-node=database] small")).toHaveText("Fox");
  await press(guest, "Read from primary");
  await expect(page.locator(".brief")).toContainText("source is fixed");
  await page.locator("[data-node=cache]").click();
  await press(page, "Refresh cache");
  await expect(guest.locator(".win")).toBeVisible();
  await expect(page.locator(".win")).toBeVisible();
});

test("a ready room fits phone and short landscape screens before launch", async ({
  page,
}) => {
  await page.goto("./#menu");
  await press(page, "Play together");
  await press(page, "Practice");
  await page.locator(".mission-row").first().click();
  await expect(page.locator(".assembly")).toContainText("No clock");
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [740, 400],
    [935, 555],
    [1024, 718],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const rail = page.locator(".rail");
    const box = await rail.boundingBox();
    expect(box?.y, width + "px").toBeGreaterThan(0);
    expect((box?.x ?? 0) + (box?.width ?? 0), width + "px").toBeLessThanOrEqual(
      width,
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await expect(
      page.getByRole("button", { name: "Start together" }),
    ).toBeInViewport();
  }
  await press(page, "Start together");
  await expect(page.locator(".stats")).toContainText("10 tries left");
});
