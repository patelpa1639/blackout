import { test, expect, type Page } from "@playwright/test";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const inspect = (p: Page, node: string) =>
  p.locator("[data-node=" + node + "]").click();
const signal = async (p: Page, name: string, active = true) => {
  const action = button(p, name);
  await action.click();
  await expect(action).toHaveAttribute("aria-pressed", String(active));
};

test("teammates can hand off a service and clear all signals with the next order test", async ({
  page,
  context,
}) => {
  await page.goto("./#menu");
  await button(page, "Choose incident").click();
  await page.locator(".mission-row").nth(4).click();
  await inspect(page, "cache");
  await expect(page.locator(".quick-signals")).toHaveCount(0);
  const fox = await context.newPage();
  await fox.setViewportSize({ width: 390, height: 844 });
  await fox.goto(page.url());
  await inspect(fox, "database");
  await signal(fox, "Check");
  await expect(page.locator(".crew-calls")).toContainText(
    "Fox · Check Database",
  );
  await expect(page.locator("[data-node=database] small")).toHaveText(
    "Fox · Check",
  );
  await page.locator(".crew-calls button").click();
  await expect(page.locator(".reading h2")).toHaveText("Database");
  await signal(page, "On it");
  await expect(fox.locator(".crew-calls")).toContainText(
    "Kite · Handling Database",
  );
  await inspect(fox, "cache");
  await signal(fox, "Hold");
  await expect(page.locator(".crew-calls")).toContainText("Fox · Hold Cache");
  await fox.reload();
  await expect(fox.locator("[data-node=cache] small")).toContainText(
    "Fox · Hold",
  );
  await inspect(fox, "cache");
  await signal(fox, "Hold", false);
  await expect(page.locator(".crew-channel")).toBeVisible();
  const lynx = await context.newPage();
  await lynx.goto(page.url());
  await inspect(lynx, "workers");
  await signal(lynx, "Check");
  await signal(fox, "Hold");
  await button(page, "Show all crew signals").click();
  await expect(page.locator("dialog .crew-calls button")).toHaveCount(3);
  await page.locator("dialog .call-hold").click();
  await expect(page.locator(".reading h2")).toHaveText("Cache");
  await inspect(page, "database");
  await button(page, "Read from primary").click();
  for (const screen of [page, fox, lynx]) {
    await expect(screen.locator(".brief")).toContainText("source is fixed");
    await expect(screen.locator(".crew-channel")).toContainText("3 players");
    await expect(screen.locator(".pin small")).toHaveCount(0);
  }
  await inspect(fox, "cache");
  await expect(button(fox, "Hold")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("[data-node=cache] small")).toHaveText("Fox");
  await button(fox, "Refresh cache").click();
  await expect(page.locator(".win")).toBeVisible();
});
