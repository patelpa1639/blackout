import { test, expect, type Page } from "@playwright/test";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const press = (p: Page, name: string) => button(p, name).click();
async function repair(p: Page, id: string) {
  await p.locator("[data-node=" + id + "]").click();
  await p.locator(".repair").click();
  await expect(p.locator(".reading")).toHaveCount(0);
}

test("two players and a viewer take over one recorded mistake and compare the same repairs after reloading", async ({
  page,
  browser,
}) => {
  await page.goto("./?utm_source=private#demo/north?step=1");
  await press(page, "Next step");
  await press(page, "Play together");
  const modal = page.getByRole("dialog");
  await expect(modal).toContainText("Start at test 2");
  await press(page, "Open crew room");
  const room = page.locator(".assembly");
  await expect(room).toContainText("Echo · Step 3 · No clock");
  await expect(room).toContainText("test 2");
  const join = (await page
    .getByRole("link", { name: "Open a second seat in a new tab" })
    .getAttribute("href"))!;
  expect(join).toMatch(/\/#room\/[a-z0-9]+$/);
  expect(join).not.toMatch(/private|north|step=|echo/i);
  await press(page, "Watch only");
  const feed = (await page
    .getByRole("link", { name: "Watch in a new tab" })
    .getAttribute("href"))!;
  expect(feed).toMatch(/\/#watch\/[a-z0-9]+$/);
  const mobile = await browser.newPage({
    viewport: { width: 375, height: 770 },
    reducedMotion: "reduce",
  });
  const viewer = await browser.newPage({
    viewport: { width: 812, height: 375 },
    reducedMotion: "reduce",
  });
  try {
    await Promise.all([mobile.goto(join), viewer.goto(feed)]);
    await expect(viewer.locator(".assembly")).toContainText(
      "Waiting for the host",
    );
    await expect(viewer.locator(".assembly .occupied")).toHaveCount(2);
    await expect(mobile.locator(".assembly")).toContainText("Fox (you)");
    await expect(button(viewer, "I’m ready")).toHaveCount(0);
    await press(mobile, "I’m ready");
    await expect(room.locator(".crew-grid > div").nth(1)).toContainText(
      "Ready",
    );
    await page.reload();
    await press(page, "Start together");
    for (const p of [page, mobile, viewer]) {
      await expect(p.locator(".stats")).toContainText("10 tries left");
      await expect(p.locator(".trace-row")).toContainText("/catalog");
      await expect(button(p, "Compare repairs")).toHaveCount(0);
    }
    await repair(mobile, "database");
    await expect(page.locator(".brief")).toContainText("source is fixed");
    await page.reload();
    await expect(page.locator(".brief")).toContainText("source is fixed");
    await repair(page, "cache");
    await expect(viewer.locator(".trace-row")).toContainText("/orders");
    await expect(mobile.locator(".trace-row")).toContainText("/orders");
    await expect(viewer.locator(".repair")).toHaveCount(0);
    await repair(mobile, "workers");
    for (const p of [page, mobile, viewer]) {
      await expect(p.locator(".win")).toContainText("one fewer repair");
      await expect(button(p, "Standings")).toHaveCount(0);
      await press(p, "Compare repairs");
      const dialog = p.getByRole("dialog");
      await expect(dialog).toContainText("Both runs start at test 2.");
      await expect(
        dialog.locator(".route-steps").first().locator("li"),
      ).toHaveCount(4);
      await expect(
        dialog.locator(".route-steps").last().locator("li"),
      ).toHaveCount(3);
      await dialog
        .getByRole("button", { name: "Back to guide", exact: true })
        .click();
      await expect(p).toHaveURL(/#demo\/north\?step=2$/);
      await expect(p.locator(".lesson-note")).toContainText("cost 30 seconds");
      await expect(button(p, "Play")).toBeVisible();
    }
  } finally {
    await Promise.all([mobile.close(), viewer.close()]);
  }
});

test("the crew starts with the recorded source repair and cannot hand off a delivery", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./#demo/replica?step=4");
  await expect(button(page, "Race Echo")).toBeVisible();
  await expect(button(page, "Play together")).toHaveCount(0);
  await press(page, "Share this step");
  await expect(button(page, "Open crew room")).toHaveCount(0);
  await press(page, "Close dialog");
  await press(page, "Previous step");
  await press(page, "Share this step");
  await press(page, "Open crew room");
  await expect(page.locator(".assembly")).toContainText("Echo · Step 4");
  await press(page, "Start together");
  await expect(page.locator(".brief")).toContainText("at test 2");
  await repair(page, "cache");
  await press(page, "Compare repairs");
  await expect(page.getByRole("dialog")).toContainText(
    "The same repairs worked again.",
  );
});

test("dismissing a slow crew request keeps the solo handoff on its chosen step", async ({
  page,
}) => {
  const held: Array<() => void> = [];
  let hold = true;
  await page.routeWebSocket(/\/sync(?:\?|$)/, (socket) => {
    const backend = socket.connectToServer();
    backend.onMessage((data) => {
      if (hold) held.push(() => socket.send(data));
      else socket.send(data);
    });
  });
  await page.goto("./#demo/replica?step=3");
  await press(page, "Play together");
  await press(page, "Open crew room");
  await expect(button(page, "Opening room…")).toBeDisabled();
  await expect.poll(() => held.length).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await press(page, "Take over here");
  await expect(page).toHaveURL(/#solo$/);
  hold = false;
  for (const send of held) send();
  await repair(page, "cache");
  await press(page, "Compare repairs");
  await expect(page.getByRole("dialog")).toContainText(
    "Both runs start at test 2",
  );
  await expect(page).toHaveURL(/#solo$/);
});
