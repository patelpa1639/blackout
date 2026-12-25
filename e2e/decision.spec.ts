import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import type { observation } from "../game/observation";

const control = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
test("the recording exposes only the board, order and history before a decision", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./#demo/north?step=2");
  await control(page, "Recorded Echo").click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toContainText("Decision 2 of 11");
  await expect(sheet.locator(".echo-input")).toContainText(
    "Fix the source first",
  );
  await expect(sheet.locator(".echo-choice")).toContainText("30 seconds lost");
  await sheet.locator(".echo-reports summary").click();
  await expect(sheet.locator("dd").filter({ hasText: "Unopened" })).toHaveCount(
    4,
  );
  await sheet.locator(".echo-json summary").click();
  const download = page.waitForEvent("download");
  await sheet.getByRole("link", { name: "Save input as JSON" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("blackout-north-input-2.json");
  const json = await readFile((await file.path())!, "utf8");
  const input = JSON.parse(json) as ReturnType<typeof observation>;
  expect(input.history).toEqual([
    { kind: "inspect", node: "cache", penalty: 0 },
  ]);
  expect(input.board.find((r) => r.node === "database")).not.toHaveProperty(
    "report",
  );
  expect(input.trace.at(-1)?.status).toBe(200);
  expect(json).not.toMatch(
    /127\.0\.0\.1|12,402|exchange|authorization|seat|\.convex\./i,
  );
  expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await control(page, "Previous decision").click();
  await expect(sheet.locator(".echo-input")).toContainText(
    "0 of 5 reports open",
  );
  await expect(sheet.locator(".echo-json pre")).not.toBeVisible();
  await control(page, "Next decision").click();
  await control(page, "Next decision").click();
  await expect(sheet.locator(".echo-input")).toContainText("Test 2");
  await expect(sheet.locator(".echo-input")).toContainText(
    "had not opened the Database report",
  );
  await control(page, "Back to guide").click();
  await expect(page.locator(".lesson-note h2")).toHaveText("Inspect Database");
  await expect(control(page, "Play")).toBeVisible();
});

test("a player can prevent the recorded mistake and compare from the preceding test", async ({
  page,
}) => {
  await page.goto("./#demo/north?step=2");
  await control(page, "Recorded Echo").click();
  await control(page, "Try from test 1").click();
  await expect(page.locator(".brief")).toContainText("test 1");
  for (const id of ["database", "cache", "workers"]) {
    await page.locator("[data-node=" + id + "]").click();
    await page.locator(".repair").click();
    await expect(page.locator(".reading")).toHaveCount(0);
  }
  await control(page, "Compare repairs").click();
  await expect(page.locator(".route-steps").nth(0).locator("li")).toHaveCount(
    5,
  );
  await expect(page.locator(".route-steps").nth(1).locator("li")).toHaveCount(
    3,
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Back to guide", exact: true })
    .click();
  await expect(page.locator(".lesson-note h2")).toHaveText("Inspect Cache");
});
