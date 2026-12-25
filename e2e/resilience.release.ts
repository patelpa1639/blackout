import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function play(page: Page) {
  await button(page, "Start incident").click();
  await expect(page.locator(".first-look")).toBeVisible();
  await page.locator("[data-node=payments]").click();
  await button(page, "Roll back payments").click();
  await expect(page.locator(".win")).toBeVisible();
  await button(page, "Incident report").click();
  await expect(page.locator(".causes")).toBeVisible();
  await expect(page.getByRole("link", { name: "Save report" })).toBeVisible();
  await button(page, "Scorecard").click();
  await expect(
    page.getByRole("link", { name: "Save scorecard" }),
  ).toBeVisible();
  await expect(page.locator(".scorecard img")).toHaveJSProperty(
    "naturalWidth",
    1600,
  );
  await button(page, "Close dialog").click();
  await button(page, "Replay").click();
  await expect(page.locator(".frame")).toContainText("Order test failed");
}

test("an existing tab retains reports and replays if a new deploy replaces its code", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("./#menu");
  await page.locator("[data-engine=webgl],[data-engine=flat]").waitFor();
  await page.route("**/code/**", (route) => route.fulfill({ status: 404 }));
  await play(page);
  await expect(page).toHaveURL(/#room\//);
  expect(errors).toEqual([]);
});

test("an already open tab can start and finish solo after losing the network without an offline install", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/island.webp", (route) => route.abort());
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("./#menu");
  await page.locator("[data-engine=webgl],[data-engine=flat]").waitFor();
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(
    false,
  );
  await context.setOffline(true);
  try {
    await expect(page.locator(".facts")).toContainText("Offline solo");
    await play(page);
    await expect(page).toHaveURL(/#solo$/);
    expect(errors).toEqual([]);
  } finally {
    await context.setOffline(false);
  }
});
