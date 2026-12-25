import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";

async function file(page: Page, label: string) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: label }).click(),
  ]);
  const path = await download.path();
  expect(path).toBeTruthy();
  return { name: download.suggestedFilename(), bytes: await readFile(path!) };
}
test("the report and spoiler-free scorecard can be saved without sharing a room link", async ({
  page,
}) => {
  const press = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("./");
  await press("Choose incident");
  await page.locator(".mission-row").nth(4).click();
  for (const node of ["cache", "database", "cache"]) {
    await page.locator('[data-node="' + node + '"]').click();
    await page.locator(".repair").click();
    await expect(page.locator(".reading")).toHaveCount(0);
  }
  await press("Incident report");
  await expect(page.locator(".lesson")).toContainText("first refresh");
  await expect(page.locator(".causes li")).toHaveCount(2);
  await page.locator(".test-log summary").click();
  await expect(page.locator(".test-line>span")).toHaveText([
    "200",
    "200",
    "200",
    "201",
  ]);
  const report = await file(page, "Save report");
  const room = new URL(page.url()).hash.split("/")[1]!;
  expect(report.name).toBe("blackout-replica.md");
  const text = report.bytes.toString();
  expect(text).toContain("npm run reproduce -- replica cache database cache");
  expect(text).toContain("StockMismatch · 3 events");
  expect(text).not.toContain(room);
  expect(text).not.toContain("http://");
  await press("Scorecard");
  await expect(page.locator(".scorecard img")).toHaveAttribute(
    "alt",
    /Afterimage.*Power restored/,
  );
  const card = await file(page, "Save scorecard");
  expect(card.name).toBe("blackout-replica.png");
  expect(card.bytes.readUInt32BE(0)).toBe(0x89504e47);
  expect(card.bytes.readUInt32BE(16)).toBe(1600);
  expect(card.bytes.readUInt32BE(20)).toBe(900);
  expect(card.bytes.includes(room)).toBe(false);
  await press("Findings");
  await press("Order trace");
  await expect(page.getByRole("dialog")).toContainText(
    "Order B-417 reached dispatch.",
  );
  await press("Close dialog");
  await expect(page.locator(".win")).toBeVisible();
});
