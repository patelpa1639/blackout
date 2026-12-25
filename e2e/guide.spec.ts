import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

function storage(page: Page) {
  return page.evaluate(() => [
    Object.entries(localStorage).sort(),
    Object.entries(sessionStorage).sort(),
  ]);
}

test("the web guide runs a separate order without changing the saved game or contacting a room", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./#start/lantern");
  await page
    .getByRole("button", { name: "Find the receipt", exact: true })
    .click();
  await expect(page.locator(".call-clue")).toContainText("No charge posted");
  const resume = page.url();
  await page.goto("./");
  await page.getByRole("button", { name: "How to play", exact: true }).click();
  const link = page.getByRole("link", { name: "Play with a guide" });
  await expect(link).toBeVisible();
  const original = await storage(page);
  expect(JSON.stringify(original)).toContain("blackout:v2:calls");
  page.on("websocket", (ws) => {
    if (ws.url().includes("/sync")) errors.push("Convex socket");
  });
  await link.click();
  await expect(page).toHaveURL(/\/guide\.html$/);
  const g = page.frameLocator('iframe[title="Blackout practice game"]');
  const start = g.locator(".opening-choices button");
  await expect(start).toHaveCount(2);
  await expect(g.getByRole("button", { name: "Host a vote" })).toHaveCount(0);
  await g.getByRole("button", { name: "How to play", exact: true }).click();
  await expect(g.getByRole("link", { name: "Play with a guide" })).toHaveCount(
    0,
  );
  await g.getByRole("button", { name: "Got it" }).click();
  await start.nth(1).click();
  await expect(page.locator("#task")).toContainText("Switch to A");
  await expect(g.locator(".call-clue")).toContainText(
    "One $12.99 charge posted",
  );
  await g.locator(".call-choice").first().press("Enter");
  await expect(g.locator(".call-ticket.safe")).toContainText("$12.99");
  await expect(page.locator("#task")).toContainText("What if?");
  await g.locator(".vote-open").click();
  await expect(page.locator("#tip")).toContainText("Follow the switches.");
  await page.locator("#reset").click();
  await expect(start.first()).toBeVisible();
  await expect(page.locator("#task")).toContainText("Charge again");
  expect(await storage(page)).toEqual(original);
  await page.getByRole("link", { name: "Exit guide" }).click();
  await expect(page.locator(".opening")).toBeVisible();
  await page.goto(resume);
  await expect(page.locator(".call-clue")).toContainText("No charge posted");
  await expect(page.locator(".prior")).toHaveAttribute("data-fix", "0");
  expect(errors).toEqual([]);
});

test("on a short phone the exit, hide, restart and hint controls stay distinct and reachable", async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./guide.html");
  const g = page.frameLocator("iframe");
  await g.locator(".opening-choices button").first().click();
  await expect(page.locator("#task")).toContainText("A");
  for (const id of ["leave", "reset", "show", "more"]) {
    const control = page.locator("#" + id);
    await expect(control).toBeInViewport({ ratio: 0.99 });
    await control.click({ trial: true });
  }
  if (browserName === "chromium") {
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
  }
  await page.locator("#more").click();
  await expect(page.locator("#details")).toContainText("one payment");
  await page.locator("#back").click();
  await page.getByRole("button", { name: "Hide guide" }).click();
  await expect(page.locator("#guide")).toBeHidden();
  await page.setViewportSize({ width: 568, height: 320 });
  await page.getByRole("button", { name: "Show guide" }).click();
  await expect(g.locator(".call-clue")).toBeVisible();
  await page.getByRole("link", { name: "Exit guide" }).click();
  await expect(page.locator(".opening-choices")).toBeVisible();
});
