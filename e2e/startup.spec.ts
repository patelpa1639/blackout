import { test, expect, type Page } from "@playwright/test";

// A cold link must not bring up the full city while it waits for a different
// page. Count actual mounted map canvases, even if a GPU is unavailable.
async function countCities(page: Page) {
  await page.addInitScript(() => {
    const maps = new WeakSet<HTMLCanvasElement>();
    let total = 0;
    new MutationObserver(() => {
      for (const element of document.querySelectorAll<HTMLCanvasElement>(
        ".city canvas",
      )) {
        if (!maps.has(element)) {
          maps.add(element);
          total++;
          document.documentElement.dataset.cities = String(total);
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });
  return () =>
    page.evaluate(() => Number(document.documentElement.dataset.cities ?? "0"));
}
test("a direct lesson uses a single city, including on the longest recording", async ({
  page,
}) => {
  const count = await countCities(page);
  await page.goto("./#demo/north?step=2");
  await expect(page.locator(".lesson-note")).toContainText("cost 30 seconds");
  await page.locator('[data-engine="webgl"],[data-engine="flat"]').waitFor();
  expect(await count()).toBe(1);
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.locator(".lesson-note h2")).toHaveText("Inspect Database");
  expect(await count()).toBe(1);
});
test("a direct race board never mounts an unused game map", async ({
  page,
}) => {
  const count = await countCities(page);
  await page.goto("./#daily");
  await page.getByRole("button", { name: "Standings", exact: true }).click();
  const url = await page.locator(".wall-link").getAttribute("href");
  await page.goto("about:blank");
  await page.goto(url!);
  await expect(page.locator(".wall-title")).toContainText("Daily outage");
  expect(await count()).toBe(0);
  await page.getByRole("button", { name: "Blackout, back to menu" }).click();
  await expect(page.locator(".landing")).toBeVisible();
  expect(await count()).toBe(1);
});
