import { expect, test } from "@playwright/test";

for (const suffix of ["js", "css"])
  test(
    "a missing " +
      suffix +
      " file gives a retry without losing the original challenge",
    async ({ page }) => {
      await page.route("**/code/index-*." + suffix, (r) => r.abort(), {
        times: 1,
      });
      await page.goto("./#try/lantern");
      const screen = page.locator("#launch");
      await expect(screen.getByRole("status")).toContainText("couldn’t load", {
        timeout: 3500,
      });
      await expect(page).toHaveURL(/#try\/lantern$/);
      await screen.getByRole("button", { name: "Reload game" }).click();
      await expect(page.locator(".call-stage")).toHaveAttribute(
        "data-phase",
        "first",
      );
      await expect(screen).toHaveCount(0);
      await expect(page).toHaveURL(/#call\/lantern$/);
      await page.keyboard.press("a");
      await expect(page.locator(".call-clue")).toContainText(
        "No charge posted",
      );
    },
  );

test("the launch screen appears before the stylesheet and yields to a styled game", async ({
  page,
}) => {
  let resume!: () => void;
  const hold = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route("**/code/index-*.css", async (r) => {
    await hold;
    await r.continue();
  });
  try {
    await page.goto("./#start/beacon", { waitUntil: "commit" });
    await expect(page.locator("#launch")).toBeVisible();
    await expect(page.locator("#launch span")).toHaveText(
      "Opening Port Meridian…",
    );
    await expect(page.locator("#launch button")).toBeHidden();
    await expect(page.locator(".opening-choices")).toHaveCount(0);
  } finally {
    resume();
  }
  await expect(page.locator(".opening-choices")).toHaveCSS("display", "grid");
  await expect(page.locator("#launch")).toHaveCount(0);
  await expect(page.locator(".opening-choices button")).toHaveCount(2);
});
