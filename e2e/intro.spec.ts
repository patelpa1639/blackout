import { test, expect, type Page } from "@playwright/test";

const start = (p: Page) => p.getByRole("button", { name: /Play the intro/ });
const pick = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
function listen(page: Page) {
  const files: string[] = [];
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (path.endsWith(".mp4") && !files.includes(path)) files.push(path);
  });
  return files;
}
async function player(page: Page) {
  const movie = page.locator(".cinema-frame video");
  await expect(movie).toBeVisible();
  return movie.evaluate((e: HTMLVideoElement) => {
    e.muted = true;
    return !!e.canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"');
  });
}

test("one tap plays the short intro for this order and a shared link waits for consent", async ({
  page,
}) => {
  const files = listen(page);
  await page.goto("./#start/lantern");
  await expect(page.locator(".open-intro")).toBeVisible();
  expect(files).toEqual([]);
  await pick(page, "Play intro, 6 seconds").click();
  await expect(page).toHaveURL(/#film\/lantern$/);
  const supported = await player(page);
  if (supported) {
    await expect
      .poll(() =>
        page
          .locator(".cinema-frame video")
          .evaluate((v: HTMLVideoElement) => v.currentTime),
      )
      .toBeGreaterThan(0.03);
    expect(files).toEqual(["/film/pay.mp4"]);
  }
  await pick(page, "Back to Blackout").click();
  await expect(page).toHaveURL(/#start\/lantern$/);
  await expect(pick(page, "Charge again")).toBeVisible();
  await page.goto("./#film/lantern");
  await expect(start(page)).toBeVisible();
  expect(
    await page.locator(".cinema-frame video").getAttribute("src"),
  ).toBeNull();
  await page.keyboard.press("b");
  await expect(page.locator(".call-clue")).toContainText("No charge posted");
  await expect(page.locator(".call-choice.prior")).toHaveAttribute(
    "data-fix",
    "1",
  );
});

test("the intro stops before the solution and passes the viewer’s pick to the real order", async ({
  page,
}) => {
  const files = listen(page);
  await page.goto("./#start/beacon");
  await pick(page, "How to play").click();
  await pick(page, "Play the six-second intro").click();
  await expect(page).toHaveURL(/#film$/);
  await expect(start(page)).toBeVisible();
  const supported = await player(page);
  await page.getByText("Read transcript", { exact: true }).click();
  await expect(page.locator(".cinema-more details")).toContainText(
    "Would you charge them again?",
  );
  await expect(page.locator(".cinema-more details")).not.toContainText(
    "already paid",
  );
  expect(files).toEqual([]);
  await start(page).click();
  if (supported) {
    const movie = page.locator(".cinema-frame video");
    await expect
      .poll(() =>
        movie.evaluate((v: HTMLVideoElement) => Math.round(v.duration * 30)),
      )
      .toBe(191);
    await expect
      .poll(() => movie.evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeGreaterThan(0.03);
    await movie.evaluate((v: HTMLVideoElement) => {
      v.currentTime = v.duration - 0.18;
    });
    await expect(page.locator(".cinema-info")).toContainText("Your turn");
    expect(files).toEqual(["/film/pay.mp4"]);
  }
  await pick(page, "Charge again").click();
  await expect(page.locator(".call-clue")).toContainText(
    "One $12.99 charge posted",
  );
  await expect(page.locator(".call-choice.prior")).toHaveAttribute(
    "data-fix",
    "1",
  );
  await expect(page.locator("video")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".call-clue")).toContainText(
    "One $12.99 charge posted",
  );
  await page.keyboard.press("a");
  await expect(page.locator(".call-headline")).toHaveText("Paid just once.");
  await expect(page.locator(".call-ticket").last()).toContainText("$25.98");
  expect(files).not.toContain("/film/blackout.mp4");
});

test("the demo seeks to an answer, then opens the same AI mistake or a paired voting room", async ({
  page,
}) => {
  const files = listen(page);
  await page.goto("./#film");
  await page.locator(".cinema-switch").click();
  await expect(page).toHaveURL(/#film\/demo$/);
  const supported = await player(page);
  await page.getByText("Read transcript", { exact: true }).click();
  await expect(page.locator(".cinema-more details")).toContainText(
    "What’s your call?",
  );
  expect(files).toEqual([]);
  if (supported) {
    const where = page.getByRole("button", { name: /Catch Echo’s mistake/ });
    await where.click();
    await expect(where).toHaveAttribute("aria-current", "true");
    expect(files).toEqual(["/film/blackout.mp4"]);
    await expect
      .poll(() =>
        page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime),
      )
      .toBeGreaterThan(38.8);
    await pick(page, "Play Echo’s mistake").click();
    await page.keyboard.press("a");
    await expect(page.locator(".call-clue")).toContainText("No charge posted");
    await page.keyboard.press("b");
    await expect(page.locator(".call-headline")).toHaveText("Payment saved.");
    await page.goto("./#film/demo");
    await player(page);
    await page.getByRole("button", { name: /Vote together/ }).click();
    await pick(page, "Try both roles").click();
    await expect(page).toHaveURL(/#rehearse$/);
    await expect(pick(page, "Start rehearsal")).toBeVisible();
  } else {
    await pick(page, "Play this order").click();
    await expect(page.locator(".call-stage")).toHaveAttribute(
      "data-phase",
      "first",
    );
  }
});

test("a failed stream never blocks the choice or downloads an answer", async ({
  page,
}) => {
  const files = listen(page);
  await page.route("**/film/pay.mp4", (route) => route.abort());
  await page.goto("./#film");
  await start(page).click();
  await expect(page.locator(".cinema-info")).toContainText("Video unavailable");
  await page.keyboard.press("a");
  await expect(page.locator(".call-choice.prior")).toHaveAttribute(
    "data-fix",
    "0",
  );
  expect(files).not.toContain("/film/blackout.mp4");
});
