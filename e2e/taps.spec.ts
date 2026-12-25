import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function start(page: Page, order = "beacon") {
  await page.goto("./#start/" + order);
  await press(page, "Charge again").click();
  await expect(page.locator(".call-clue")).toBeVisible();
  await page.locator(".call-choice").first().press("Enter");
  await press(page, "What if?").click();
  await press(page, "Try rapid taps").click();
  await expect(page.locator(".tap-bill")).toHaveCount(2);
}
async function bills(page: Page, a: string, b: string) {
  await expect(page.locator(".tap-bill strong")).toHaveText([a, b]);
  await expect(page.locator(".tap-output")).toHaveAttribute(
    "aria-busy",
    "false",
  );
}
test("seven simultaneous retries compare both ledgers and a new Sentry event, offline and unscored", async ({
  page,
  browserName,
}) => {
  await start(page);
  const saved = () =>
    page.evaluate(() => sessionStorage.getItem("blackout:v2:calls"));
  const before = await saved();
  const urls: string[] = [];
  await page.context().setOffline(true);
  page.on("request", (r) => {
    if (!/\.(?:webp|woff2)$/.test(r.url())) urls.push(r.url());
  });
  await bills(page, "$12.99", "$12.99");
  await expect(press(page, "Tap Pay again")).toBeFocused();
  await press(page, "7 at once").click();
  await bills(page, "$12.99", "$103.92");
  await expect(page.locator(".tap-marks .posted")).toHaveCount(9);
  await expect(page.locator(".tap-lesson")).toContainText("$90.93");
  await page.getByText("Inspect the payments").click();
  await expect(page.locator(".tap-row")).toHaveCount(14);
  await expect(page.locator(".tap-row").last()).toContainText("B-417-08");
  await expect(page.locator(".tap-row").first()).toContainText("B-417-01");
  await page.locator(".tap-log .test-event summary").click();
  await expect(page.locator(".tap-log .test-event")).toContainText(
    "8 payments posted",
  );
  const event = await page
    .locator(".tap-log .test-event code")
    .first()
    .textContent();
  expect(event).toMatch(/^Event [a-f\d]{32}$/);
  if (browserName === "chromium") {
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
  }
  await press(page, "Closed unpaid").click();
  await bills(page, "$0.00", "$90.93");
  await expect(page.locator(".tap-lesson")).toContainText("$77.94");
  await page.getByText("Inspect the payments").click();
  await expect(page.locator(".tap-row").first()).toContainText("409");
  await expect(
    page.locator(".tap-log .test-event code").first(),
  ).not.toHaveText(event!);
  await press(page, "Compare the clues").click();
  await expect(press(page, "Try rapid taps")).toBeFocused();
  await expect(page.locator(".experiment-case").first()).toContainText(
    "One $12.99 charge posted",
  );
  await press(page, "Back to your order").click();
  await expect(press(page, "What if?")).toBeFocused();
  expect(await saved()).toEqual(before);
  expect(urls).toEqual([]);
});

test("rapid taps cannot skip past the eighth charge or put old totals back after reset", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await start(page, "lantern");
  await bills(page, "$0.00", "$0.00");
  const button = page.locator(".tap-actions .primary");
  await expect(button).toBeInViewport({ ratio: 0.99 });
  await button.press("Enter");
  await bills(page, "$0.00", "$12.99");
  await button.click({ clickCount: 12 });
  await bills(page, "$0.00", "$90.93");
  await expect(button).toBeDisabled();
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(button).toBeInViewport({ ratio: 0.99 });
  await press(page, "Paid already").click();
  await bills(page, "$12.99", "$103.92");
  await press(page, "Reset taps").click();
  await bills(page, "$12.99", "$12.99");
  await expect(page.locator(".tap-count")).toContainText("0 / 7");
  await button.press("Space");
  await bills(page, "$12.99", "$25.98");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).toHaveCount(0);
  await expect(page.locator(".call-ticket").first()).toContainText("$0.00");
});
