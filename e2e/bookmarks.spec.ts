import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const press = (p: Page, name: string) => button(p, name).click();
async function allowCopy(p: Page) {
  await p.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        async writeText(text: string) {
          document.body.dataset.copied = text;
        },
      },
    });
  });
}
async function copy(p: Page, buttonLabel: string) {
  await press(p, buttonLabel);
  await expect(
    p.getByRole("dialog").getByRole("button", { name: "Copied", exact: true }),
  ).toBeVisible();
  const value = await p.locator("body").getAttribute("data-copied");
  expect(value).toBeTruthy();
  return value!;
}
async function fix(p: Page, node: string) {
  await p.locator("[data-node=" + node + "]").click();
  await p.locator(".repair").click();
  await expect(p.locator(".reading")).toHaveCount(0);
}
test("a shared mistake opens at the chosen event, pauses playback and branches into a separate practice", async ({
  page,
  browser,
}) => {
  await allowCopy(page);
  await page.goto("./?from=private#menu");
  await press(page, "Choose incident");
  await page.locator(".mission-row").nth(4).click();
  await expect(page.locator(".first-look")).toBeVisible();
  const address = page
    .url()
    .replace("?from=private", "")
    .replace("#room/", "#review/");
  const reader = await browser.newPage({
    reducedMotion: "reduce",
    viewport: page.viewportSize()!,
  });
  try {
    // A stale or guessed review link must never join the live drill.
    await reader.goto(address + "?event=1");
    await expect(
      reader.getByText(/Only completed incidents have a replay/),
    ).toBeVisible();
    await expect(reader.locator(".reading,.replay,.assembly")).toHaveCount(0);
    await fix(page, "cache");
    await expect(page.locator(".penalized")).toBeVisible();
    await fix(page, "database");
    await fix(page, "cache");
    await expect(page.locator(".win")).toBeVisible();
    await press(page, "Replay");
    await press(page, "Next event");
    await press(page, "Next event");
    const focus = await page.locator(".frame").innerText();
    expect(focus).toContain("+30s");
    await press(page, "Play");
    await press(page, "Share replay");
    await expect(page.locator("dialog")).toContainText("Event 3");
    const url = await copy(page, "Copy replay link");
    expect(url).toBe(address + "?event=3");
    await press(page, "Close dialog");
    await expect(button(page, "Play")).toBeVisible();
    await reader.goto(url);
    const slider = reader.getByRole("slider", { name: "Replay position" });
    await expect(slider).toHaveValue("2");
    await expect(slider).toHaveAttribute("aria-valuetext", /^Event 3 of \d+\./);
    expect(await reader.locator(".frame").innerText()).toBe(focus);
    await reader.reload();
    await expect(slider).toHaveValue("2");
    expect(
      await reader.evaluate(() => sessionStorage.getItem("blackout:v2:seat")),
    ).toBeNull();
    await press(reader, "Practice from here");
    await expect(reader.locator(".stats")).toContainText("10 tries left");
    await fix(reader, "database");
    await fix(reader, "cache");
    await press(reader, "Previous results");
    await expect(reader).toHaveURL(url);
    await expect(slider).toHaveValue("2");
    await press(reader, "Back to results");
    await expect(reader.locator(".win")).toBeVisible();
    await expect(button(reader, "Challenge")).toHaveCount(0);
    await expect(page.getByRole("slider")).toHaveValue("2");
    await reader.goto(address + "?event=999");
    await expect(slider).toHaveValue("0");
    await press(reader, "Blackout, back to menu");
    await expect(reader.locator(".record")).not.toContainText("of 6 restored");
    await expect(button(reader, "Guided demo")).toBeVisible();
  } finally {
    await reader.close();
  }
});

test("a guide bookmark preserves a paused decision and excludes incidental tracking fields", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await allowCopy(page);
  await page.goto("./?ref=private#demo/north?step=1&secret=private");
  await press(page, "Next step");
  await expect(page.locator(".lesson-note")).toContainText("cost 30 seconds");
  await press(page, "Share this step");
  await expect(page.getByRole("dialog")).toContainText("Step 3");
  const url = await copy(page, "Copy guide link");
  expect(url).toBe(page.url().split("?")[0] + "#demo/north?step=2");
  await press(page, "Close dialog");
  await press(page, "Blackout, back to menu");
  await page.goto(url);
  await expect(button(page, "Play")).toBeVisible();
  await expect(page.locator(".lesson-note")).toContainText("cost 30 seconds");
  await expect(button(page, "Take over here")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("sharing from a spectator preserves its separate read-only handle", async ({
  page,
  context,
}) => {
  await page.goto("./#menu");
  await press(page, "Play together");
  await page.locator(".mission-row").first().click();
  await expect(page).toHaveURL(/#room\/[a-z0-9]+$/);
  const room = page.url().split("#room/")[1];
  await press(page, "Watch only");
  const tab = page.getByRole("link", { name: "Watch in a new tab" });
  await expect(tab).toBeVisible();
  const url = (await tab.getAttribute("href"))!;
  const viewer = await context.newPage();
  await allowCopy(viewer);
  await viewer.goto(url);
  await expect(viewer.locator(".spectate")).toBeVisible();
  await press(page, "Start together");
  await fix(page, "payments");
  await press(viewer, "Share replay");
  const copied = await copy(viewer, "Copy replay link");
  expect(copied).toBe(url.replace("#watch/", "#review/") + "?event=1");
  expect(copied).not.toContain(room);
  await viewer.goto(copied);
  await expect(viewer.locator(".replay")).toBeVisible();
  await expect(viewer.getByRole("slider")).toHaveValue("0");
});
