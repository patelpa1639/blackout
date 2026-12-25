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

test("touches at the same spot across a vote and its clue only count once", async ({
  page,
}) => {
  await page.goto("./#start/beacon");
  // Some touch browsers send two distinct clicks with detail=1, even when
  // rendering the clue replaces the button originally beneath the finger.
  await page
    .getByRole("button", { name: "Charge again", exact: true })
    .evaluate(async (start) => {
      const tap = (el: Element) =>
        el.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
            detail: 1,
            clientX: 174,
            clientY: 499,
          }),
        );
      tap(start);
      const until = performance.now() + 3000;
      while (
        !document.querySelector(".call-choice.prior") &&
        performance.now() < until
      )
        await new Promise((resolve) => requestAnimationFrame(resolve));
      const button = document.querySelector(".call-choice.prior");
      if (!button) throw Error("Missing final vote");
      tap(button);
    });
  await expect(page.locator(".call-clue")).toBeVisible();
  await expect(page.locator(".call-instruction")).toContainText(
    "Double tap ignored. Pick again.",
  );
  await page.keyboard.press("a");
  await expect(page.locator(".call-instruction [role=status]")).toHaveCount(0);
  await expect(page.locator(".call-ticket.safe")).toContainText("$12.99");
});

test("a rematch is not the first half of a double tap on an answer", async ({
  page,
}) => {
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "blackout:v2:calls",
      JSON.stringify({
        seed: 0,
        turn: 2,
        phase: "complete",
        picks: [0, 0, 1, 1, 1, 1],
      }),
    ),
  );
  await page.goto("./#call");
  await page
    .getByRole("button", { name: "Play the flip side" })
    .evaluate(async (start) => {
      const tap = (el: Element) =>
        el.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
            detail: 1,
            clientX: 319,
            clientY: 518,
          }),
        );
      tap(start);
      const until = performance.now() + 3000;
      while (
        !document.querySelector(".call-choice") &&
        performance.now() < until
      )
        await new Promise((resolve) => requestAnimationFrame(resolve));
      const button = document.querySelector(".call-choice");
      if (!button) throw Error("Missing first vote");
      tap(button);
    });
  await expect(page.locator(".call-clue")).toContainText("No charge posted.");
});

test("an unrelated action breaks the double tap sequence even when touch click counts continue", async ({
  page,
}) => {
  await page.goto("./#start/beacon");
  await button(page, "Charge again").click();
  await expect(page.locator(".call-clue")).toBeVisible();
  await button(page, "How to play").click();
  await button(page, "Got it").click();
  await page.locator(".call-choice.prior").dispatchEvent("click", {
    detail: 2,
    bubbles: true,
    cancelable: true,
    clientX: 172,
    clientY: 526,
  });
  await expect(page.locator(".call-ticket.failed")).toContainText("$25.98");
});
