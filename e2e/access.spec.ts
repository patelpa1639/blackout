import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

async function audit(page: Page, state: string) {
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect
    .soft(
      violations.map((rule) => ({
        rule: rule.id,
        nodes: rule.nodes.map((n) => n.target),
        message: rule.nodes[0]?.failureSummary,
      })),
      state,
    )
    .toEqual([]);
}
for (const viewport of [
  { width: 1366, height: 820 },
  { width: 390, height: 844 },
]) {
  test(
    "accessibility across the full drill at " + viewport.width + "px",
    async ({ page }) => {
      test.setTimeout(90000);
      await page.setViewportSize(viewport);
      const press = async (name: string | RegExp) =>
        page
          .getByRole("button", { name, exact: typeof name === "string" })
          .click();
      const dismiss = async () => press("Close dialog");
      const modal = async (name: string | RegExp) => {
        await press(name);
        await expect(page.getByRole("dialog")).toBeVisible();
        await audit(page, String(name));
        await dismiss();
      };
      await page.goto("./");
      await expect(page.locator(".landing")).toBeVisible();
      await audit(page, "Menu");
      await modal("Settings");
      await modal("Choose incident");
      await modal("How to play");
      await press("Race Echo");
      await page.locator(".mission-row").nth(1).click();
      await expect(page.locator(".first-look")).toBeVisible();
      await audit(page, "Live incident");
      await modal(/^Invite /);
      await modal("Voice");
      await modal("All services");
      await page.locator(".race-bar").click();
      await audit(page, "Activity log");
      await dismiss();
      await page.locator(".trace-row").click();
      await audit(page, "Order trace");
      await dismiss();
      await page.locator("[data-node=cache]").click();
      await audit(page, "Inspection");
      await page.locator(".repair").click();
      await expect(page.locator(".win")).toBeVisible();
      await audit(page, "Success");
      await page.locator(".rival-result").click();
      await expect(page.locator(".comparisons")).toContainText("Your crew");
      await expect(page.locator("dialog")).toContainText("Mastra recorded");
      await audit(page, "Recorded rival");
      await dismiss();
      await press("Replay");
      await audit(page, "Replay");
      await press("Practice from here");
      await expect(page.locator(".brief")).toContainText("Rewound");
      await page.locator("[data-node=cache]").click();
      await page.locator(".repair").click();
      await press("Compare repairs");
      await audit(page, "Compare repairs");
    },
  );
}
