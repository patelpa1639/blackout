import { test, expect, type Page } from "@playwright/test";
import { parseShipment } from "../game/shipment";
import { testBoth } from "../lab/calls";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
test("the first click is a decision and reload keeps the clue and the original pick", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET") requests.push(r.url());
  });
  await page.goto("./");
  await expect(page.locator(".opening h2")).toContainText("$12.99");
  await expect(page.locator(".opening-choices button")).toHaveCount(2);
  await expect(page.locator(".opening-choices")).not.toContainText(
    "charge posted",
  );
  await button(page, "Charge again").dblclick();
  await expect(page.locator(".call-clue")).toBeVisible();
  const seed = parseShipment(new URL(page.url()).hash.slice(1));
  if (seed === null) throw Error("Missing order");
  const result = await testBoth(seed, 0);
  await expect(page.locator(".call-clue")).toContainText(result.clue.detail);
  await page.reload();
  await expect(page.locator(".call-choice.prior")).toHaveAttribute(
    "data-fix",
    "1",
  );
  await expect(page.locator(".call-clue")).toContainText(result.clue.detail);
  await page.keyboard.press("a");
  await expect(page.locator(".call-ticket")).toHaveCount(2);
  await expect(page.locator(".call-ticket").first()).toContainText(
    result.results[0].value,
  );
  await expect(page.locator(".call-ticket").last()).toContainText(
    result.results[1].value,
  );
  expect(requests).toEqual([]);
});

test("a player can switch after the clue and replay the opposite case from the opening", async ({
  page,
}) => {
  await page.goto("./#start/beacon");
  await button(page, "How to play").click();
  await expect(page.getByRole("dialog")).toContainText("recorded AI");
  await page.keyboard.press("b");
  await expect(page.locator(".opening")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("b");
  await expect(page.locator(".call-clue")).toContainText(
    "One $12.99 charge posted",
  );
  await page.keyboard.press("a");
  await expect(page.locator(".call-ticket.failed")).toContainText("$25.98");
  await page.goto("./#start/lantern");
  await button(page, "Find the receipt").press("Enter");
  await expect(page.locator(".call-clue")).toContainText("No charge posted");
  await page.keyboard.press("b");
  await expect(page.locator(".call-ticket.safe")).toContainText("Charge again");
  await button(page, "Blackout, back to menu").click();
  await expect(button(page, "Start incident")).toBeVisible();
});

test("online voting and the full menu stay one click away", async ({
  page,
}) => {
  await page.goto("./");
  await button(page, "Join a vote").click();
  await expect(page.locator(".vote-form")).toBeVisible();
  await page.goto("./");
  await page.getByRole("button", { name: /^Host a vote/ }).click();
  await expect(
    page.getByRole("button", { name: /^Rehearse both roles/ }),
  ).toBeVisible();
  await page.goto("./");
  await button(page, "All modes").click();
  await expect(page).toHaveURL(/#menu$/);
  await page.reload();
  await expect(button(page, "Choose incident")).toBeVisible();
  await expect(button(page, "Play together")).toBeVisible();
});
