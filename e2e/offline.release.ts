import { test, expect, type Page } from "@playwright/test";
import { closeups } from "../web/city/dispatch";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function settings(page: Page) {
  await button(page, "Settings").click();
  await expect(page.getByRole("dialog")).toBeVisible();
}
async function packs(page: Page) {
  return page.evaluate(async () => {
    const all = await caches.keys();
    const keys = all.filter((key) => key.startsWith("blackout:solo:"));
    const paths = await Promise.all(
      keys.map(async (name) =>
        (await (await caches.open(name)).keys()).map(
          (r) => new URL(r.url).pathname,
        ),
      ),
    );
    return { all, keys, paths: paths.flat() };
  });
}
test("save, cold-start offline, win against Echo, reload and remove only the game", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  expect((await packs(page)).keys).toHaveLength(0);
  await page.evaluate(() => caches.open("unrelated-site").then(() => true));
  await settings(page);
  await button(page, "Save").click();
  await expect(page.getByText("Solo copy saved")).toBeVisible({
    timeout: 20000,
  });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const saved = await packs(page);
  expect(saved.keys).toHaveLength(1);
  expect(saved.paths).toContain("/index.html");
  expect(saved.paths).toContain("/guide.html");
  expect(saved.paths).toContain("/sound/harbor.mp3");
  expect(saved.paths).toContain("/sound/print.mp3");
  expect(saved.paths).toContain("/island-phone.webp");
  for (const name of closeups) expect(saved.paths).toContain("/" + name);
  expect(saved.paths.some((x) => x.includes("/code/sentry-"))).toBe(true);
  expect(
    saved.paths
      .filter((path) => /^\/(?:echo\.html|film\/|code\/echo-)/.test(path))
      .sort(),
  ).toEqual(["/film/pay.jpg", "/film/pay.mp4"]);
  expect(
    saved.paths.some(
      (x) =>
        x.includes("trial") || x.startsWith("/order/") || x.endsWith(".br"),
    ),
  ).toBe(false);
  await button(page, "Done").click();
  const base = page.url();
  // Keep a real shared room open while the other tab starts disconnected.
  await button(page, "All modes").click();
  await button(page, "Start incident").click();
  await expect(page.locator(".first-look")).toBeVisible();
  const room = page.url();
  const cold = await context.newPage();
  cold.on("pageerror", (e) => errors.push(e.message));
  await context.setOffline(true);
  try {
    // The guide and the game it embeds have different entry points.
    await cold.goto(base + "guide.html");
    const guided = cold.frameLocator('iframe[title="Blackout practice game"]');
    await guided.locator(".opening-choices button").last().click();
    await expect(cold.locator("#task")).toContainText("Switch to A");
    await guided.locator(".call-choice").first().press("Enter");
    await expect(guided.locator(".call-ticket.safe")).toContainText("$12.99");
    await cold.getByRole("link", { name: "Exit guide" }).click();
    await expect(cold.locator(".opening-choices")).toBeVisible();
    await cold.goto(base + "?return=1");
    const sample = await cold.evaluate(async () => {
      const r = await fetch("./film/pay.mp4", {
        headers: { Range: "bytes=4-7" },
      });
      return [r.status, await r.text()];
    });
    expect(sample).toEqual([206, "ftyp"]);
    await button(cold, "Intro 0:06").click();
    await expect(cold.locator(".cinema-switch")).toHaveCount(0);
    const clip = cold.locator(".cinema-frame video");
    const supported = await clip.evaluate((v: HTMLVideoElement) => {
      v.muted = true;
      return v.canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"');
    });
    if (supported) {
      await expect
        .poll(() => clip.evaluate((v: HTMLVideoElement) => v.duration))
        .toBeCloseTo(191 / 30, 2);
      await clip.evaluate((v: HTMLVideoElement) => {
        v.currentTime = v.duration - 0.25;
      });
      await expect(cold.locator(".cinema-info")).toContainText("Your turn");
    }
    await button(cold, "Back to Blackout").click();
    await button(cold, "All modes").click();
    await expect(cold.locator(".facts")).toContainText("Offline solo");
    await cold.locator('[data-engine="webgl"],[data-engine="flat"]').waitFor();
    await button(cold, "Race Echo").click();
    await cold.locator(".mission-row").nth(1).click();
    await expect(cold).toHaveURL(/#solo\?echo$/);
    await expect(cold.locator(".race-bar")).toContainText("Echo");
    await cold.locator("[data-node=cache]").click();
    await button(cold, "Refresh cache").click();
    await expect(cold.locator(".win")).toBeVisible();
    await cold.reload();
    await expect(cold.locator(".win")).toBeVisible();
    await expect(cold.locator(".rival-result")).toContainText("Echo");
    await expect(button(cold, "Invite crew")).toHaveCount(0);
    await button(cold, "Incident report").click();
    await button(cold, "Scorecard").click();
    await expect(cold.locator(".scorecard img")).toBeVisible();
    await button(cold, "Close dialog").click();
    await button(cold, "Replay").click();
    await button(cold, "Order trace").click();
    await expect(cold.getByText("Sentry · StockMismatch")).toBeVisible();
    // The worker must not manufacture a healthy response for a server trial.
    const trial = await cold.evaluate(async () => {
      try {
        const res = await fetch("./trial/stock?fix=cache", {
          cache: "no-store",
        });
        return res.status;
      } catch {
        return 0;
      }
    });
    expect(trial).toBe(0);
    await cold.goto(room);
    await expect(cold.getByRole("dialog")).toContainText("needs a connection");
    await expect(button(cold, "Retry this link")).toBeEnabled();
  } finally {
    await context.setOffline(false);
  }
  await button(cold, "Retry this link").click();
  await expect(cold.locator(".first-look")).toBeVisible({ timeout: 18000 });
  await expect(page.locator(".invite span")).toHaveText("2/4", {
    timeout: 18000,
  });
  await cold.close();
  await settings(page);
  await button(page, "Remove").click();
  await expect(button(page, "Save")).toBeEnabled();
  const after = await packs(page);
  expect(after.all).toContain("unrelated-site");
  expect(after.keys).toHaveLength(0);
  expect(errors).toEqual([]);
});
