import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const press = (page: Page, name: string) => button(page, name).click();

test("the comparison button stays under the pointer after the last repair", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./#demo/north?step=2");
  await press(page, "Take over here");
  for (const node of ["database", "cache", "workers"]) {
    await page.locator("[data-node=" + node + "]").click();
    await page.locator(".repair").click();
    await expect(page.locator(".reading")).toHaveCount(0);
  }
  const compare = button(page, "Compare repairs");
  await expect(compare).toBeVisible();
  // The last repair can leave a pointer on the bottom pixel of this button.
  // Moving the button on hover made Chrome enter and leave it every frame.
  await page.mouse.move(1, 1);
  const box = () =>
    compare.evaluate((el) => el.getBoundingClientRect().toJSON());
  const initial = await box();
  await compare.hover();
  expect(await box()).toEqual(initial);
  await page.mouse.down();
  expect(await box()).toEqual(initial);
  await page.mouse.up();
  await expect(page.locator(".comparisons")).toContainText("Switch route");
});

test("the guide supports inspection, an offline handoff and returning to the same decision", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  const sockets: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("websocket", (ws) => {
    if (ws.url().includes("/sync")) sockets.push(ws.url());
  });
  await page.goto("./#menu");
  await press(page, "How to play");
  await press(page, "Watch a guided drill");
  await expect(page).toHaveURL(/#demo\/replica$/);
  await expect(page.locator(".lesson-card h1")).toHaveText("Afterimage");
  await expect(page.locator(".lesson-note")).toContainText("200 OK");
  // Motion is disabled in this test. Reading a report never advances the guide.
  await expect(button(page, "Play")).toBeVisible();
  await press(page, "Recorded Echo");
  await expect(page.locator("dialog")).toContainText("Mastra recorded");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Back to guide", exact: true })
    .click();
  await page.locator("[data-node=database]").click();
  await expect(page.locator("dialog")).toContainText("12,402");
  await press(page, "Close dialog");
  await press(page, "Next step");
  await expect(page.locator(".lesson-note h2")).toHaveText("Inspect Cache");
  await press(page, "Next step");
  await press(page, "Next step");
  await expect(page.locator(".lesson-note h2")).toHaveText("Read from primary");
  await page.locator(".trace-row").click();
  await expect(page.locator("dialog")).toContainText("Sentry · StockMismatch");
  await press(page, "Close dialog");
  await context.setOffline(true);
  try {
    await press(page, "Take over here");
    await expect(page).toHaveURL(/#solo$/);
    await expect(page.locator(".brief")).toContainText(
      "You took over at test 2",
    );
    await expect(page.locator(".stats")).toContainText("10 tries left");
    await page.locator("[data-node=cache]").click();
    await press(page, "Refresh cache");
    await press(page, "Compare repairs");
    await expect(page.locator(".comparisons")).toContainText("Echo");
    await expect(page.locator(".comparisons")).toContainText("This run");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Back to guide", exact: true })
      .click();
    await expect(page).toHaveURL(/#demo\/replica\?step=3$/);
    await expect(page.locator(".lesson-note h2")).toHaveText(
      "Read from primary",
    );
    await expect(button(page, "Play")).toBeVisible();
    await press(page, "Next step");
    await expect(page.locator(".pin.ok")).toHaveCount(5);
    await expect(page.locator(".lesson-note")).toContainText(
      "All four checks passed",
    );
    await expect(button(page, "Race Echo")).toBeVisible();
    await press(page, "Blackout, back to menu");
    await expect(page.locator(".record")).not.toContainText("of 6 restored");
    await expect(button(page, "Guided demo")).toBeVisible();
    expect(sockets).toEqual([]);
  } finally {
    await context.setOffline(false);
  }
  expect(errors).toEqual([]);
});

test("the player can interrupt a recorded mistake, save a branch and return to Echo", async ({
  page,
}) => {
  await page.goto("./#menu");
  await press(page, "Race Echo");
  const featured = page.getByRole("button", { name: /Play Echo’s mistake/ });
  await expect(featured).toContainText("beat 4 repairs");
  await expect(featured).toContainText("30s lost");
  await featured.click();
  await expect(page).toHaveURL(/#demo\/north\?step=2$/);
  await expect(page.locator(".lesson-note")).toContainText("30 seconds");
  await expect(page.locator(".pin.unknown")).toHaveCount(4);
  await press(page, "Take over here");
  await expect(page.locator(".brief")).toContainText("test 2");
  await page.reload();
  for (const node of ["database", "cache", "workers"]) {
    await page.locator("[data-node=" + node + "]").click();
    await page.locator(".repair").click();
    await expect(page.locator(".reading")).toHaveCount(0);
  }
  await expect(page.locator(".outcome")).toContainText("one fewer repair");
  await press(page, "Compare repairs");
  await expect(page.locator(".comparisons")).toContainText("Echo");
  await expect(page.locator(".comparisons")).toContainText("Switch route");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Back to guide", exact: true })
    .click();
  await expect(page.locator(".lesson-note")).toContainText("30 seconds");
  await press(page, "Previous step");
  await expect(page.locator(".lesson-note")).toContainText("Inspect Cache");
});

test("shortcuts in the main game cannot affect the guided city", async ({
  page,
}) => {
  await page.goto("./#demo");
  await expect(page.locator(".lesson-card")).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.press("2");
  await page.keyboard.press("v");
  await expect(page.locator(".reading, dialog")).toHaveCount(0);
  await expect(page.locator(".lesson-card .eyebrow")).toContainText("Step 1");
  await press(page, "Play");
  await expect(button(page, "Pause")).toBeVisible();
  await page.locator("[data-node=cache]").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Back to guide", exact: true })
    .click();
  await expect(button(page, "Play")).toBeVisible();
  await page.getByRole("slider").press("End");
  await press(page, "Race Echo");
  await expect(page.locator(".brief")).toContainText("Afterimage");
  await expect(page.locator(".race-bar")).toContainText("Echo");
});

test("the guide restores keyboard focus and gives the slider a descriptive value", async ({
  page,
}) => {
  await page.goto("./#demo/replica?step=2");
  const slider = page.getByRole("slider", { name: "Guide position" });
  await expect(slider).toHaveAttribute(
    "aria-valuetext",
    "Step 3 of 5. Inspect Database",
  );
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("3");
  const control = page.locator(".trace-row");
  await control.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(control).toBeFocused();
  const service = page.locator("[data-node=cache]");
  await service.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toContainText("saved");
  await page.keyboard.press("Escape");
  await expect(service).toBeFocused();
});

test("new players can start the guide from home and switch examples without carrying over a decision", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./#menu");
  await context.setOffline(true);
  try {
    await press(page, "Guided demo");
    await expect(page).toHaveURL(/#demo\/replica$/);
    await press(page, "Next step");
    await expect(page.locator(".lesson-note h2")).toHaveText("Inspect Cache");
    await page.evaluate(() => (location.hash = "#demo/north?step=2"));
    await expect(page.locator(".lesson-note")).toContainText("30 seconds");
    await page.evaluate(() => (location.hash = "#demo/checkout?step=0"));
    await expect(page.locator(".lesson-card h1")).toHaveText("Checkout crash");
    await expect(page.locator(".lesson-note h2")).toHaveText(
      "A customer gets stuck",
    );
    await press(page, "Blackout, back to menu");
    await press(page, "Start incident");
    await page.locator("[data-node=payments]").click();
    await page.locator(".repair").click();
    await expect(page.locator(".win")).toBeVisible();
    await press(page, "Blackout, back to menu");
    await expect(page.locator(".record")).toContainText("1 of 6 restored");
    await press(page, "How to play");
    await press(page, "Watch a guided drill");
    await expect(page.locator(".lesson-card h1")).toHaveText("Afterimage");
    expect(errors).toEqual([]);
  } finally {
    await context.setOffline(false);
  }
});
