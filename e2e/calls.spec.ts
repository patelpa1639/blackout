import { test, expect, type Page } from "@playwright/test";
import {
  calls,
  choices,
  mirror,
  turns,
  type Choice,
  type Turn,
} from "../game/calls";
import { callHash, parseShipment } from "../game/shipment";
import { testBoth } from "../lab/calls";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const take = (page: Page, n: Choice) => page.locator('[data-fix="' + n + '"]');
const phase = (page: Page, value: string) =>
  expect(page.locator(".call-stage")).toHaveAttribute("data-phase", value);
const pick = (page: Page, n: Choice) =>
  page.keyboard.press(n === 0 ? "a" : "b");
const forward = async (page: Page, turn: Turn) => {
  await page.locator(".reveal-actions .primary").click();
  if (turn === 2) await phase(page, "complete");
  else
    await expect(page.locator(".call-stage")).toHaveAttribute(
      "data-stop",
      String(turn + 1),
    );
};
test("one fictional order, two working copies and a replay with opposite clues", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./#menu");
  await button(page, "Make the call").click();
  await phase(page, "first");
  const seed = parseShipment(new URL(page.url()).hash.slice(1));
  if (seed === null) throw Error("Expected a shipment URL");
  for (const code of [seed, mirror(seed)]) {
    for (const turn of turns) {
      const item = calls[turn];
      const check = await testBoth(code, turn);
      const bad = check.success === 0 ? 1 : 0;
      await phase(page, "first");
      await expect(page.locator(".call-headline")).toHaveText(item.title);
      await expect(page.locator(".call-report")).toHaveText(item.report);
      await expect(page.locator(".call-caption")).toContainText(item.goal);
      await expect(
        page.locator(".call-clue,.test-event,.call-ticket,.echo-quote"),
      ).toHaveCount(0);
      for (const n of choices) {
        await expect(take(page, n)).toContainText(item.fixes[n].name);
        await expect(take(page, n)).toContainText(item.fixes[n].effect);
      }
      await take(page, bad).click();
      await phase(page, "final");
      await expect(page.locator(".call-clue")).toContainText(check.clue.detail);
      await expect(take(page, bad)).toContainText("First pick");
      await expect(
        page.locator(".test-event,.call-ticket,.echo-quote"),
      ).toHaveCount(0);
      await take(page, check.success).click();
      await phase(page, "reveal");
      await expect(page.locator(".calls-line").first()).toContainText(
        "Switched",
      );
      for (const n of choices) {
        const ticket = page.locator(".call-ticket").nth(n);
        await expect(ticket).toContainText(check.results[n].value);
        await expect(ticket).toContainText(check.results[n].title);
        await expect(ticket).toContainText(check.results[n].detail);
      }
      await expect(page.locator(".call-ticket.safe")).toContainText(
        "Your call",
      );
      await forward(page, turn);
    }
    await expect(page.locator(".final-pair>div").first()).toContainText(
      code === seed ? "3/3" : "6/6",
    );
    await expect(page.locator(".order-ledger .ledger-row")).toHaveCount(3);
    if (code === seed) {
      await expect(button(page, "Compare orders")).toHaveCount(0);
      await page.locator(".score-actions .primary").click();
      await phase(page, "first");
      expect(new URL(page.url()).hash).toBe(callHash(mirror(seed)));
      await page.reload();
      await phase(page, "first");
      await expect(button(page, "Compare orders")).toHaveCount(0);
    }
  }
  await expect(page.locator(".call-headline")).toHaveText("You beat Echo.");
  await expect(page.locator(".combined-score")).toContainText("You 3/3");
  await expect(page.locator(".final-pair")).toContainText("Echo 5/6");
  await button(page, "Compare orders").click();
  const comparison = page.getByRole("dialog");
  await expect(comparison).toHaveAccessibleName("You beat Echo overall.");
  const totals = comparison.locator("tbody tr td:last-child");
  await expect(totals).toHaveText(["6/6", "5/6"]);
  for (const turn of turns) {
    await button(page, calls[turn].place).click();
    const clues = comparison.locator(".compare-order p");
    await expect(clues).toHaveText([
      (await testBoth(seed, turn)).clue.detail,
      (await testBoth(mirror(seed), turn)).clue.detail,
    ]);
    await expect(comparison.locator(".compare-order .down")).toHaveCount(
      turn === 0 ? 1 : 0,
    );
  }
  await page.keyboard.press("Escape");
  await expect(button(page, "Compare orders")).toBeFocused();
  await page.locator(".ledger-row").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await button(page, "Close dialog").click();
  await expect(page.locator(".ledger-row").first()).toBeFocused();
  await button(page, "Share results").click();
  await expect(page.locator(".slip-art img")).toHaveAttribute(
    "alt",
    /Two orders.*Player 6 of 6/,
  );
  await button(page, "This order").click();
  await expect(page.locator(".slip-art img")).toHaveAttribute(
    "alt",
    /Player 3 of 3/,
  );
  await button(page, "Close dialog").click();
  await expect(button(page, "Share results")).toBeFocused();
  await button(page, "Start a full incident").click();
  await expect(page.locator(".brief h1")).toContainText("Midnight rush");
  expect(errors).toEqual([]);
});
test("the ledger catches a second debit even after HTTP 201, with the recorded input available", async ({
  page,
}) => {
  await page.goto("./#call");
  await phase(page, "first");
  await pick(page, 1);
  await phase(page, "final");
  await expect(page.locator(".call-clue")).toContainText(
    "One $12.99 charge posted",
  );
  await pick(page, 1);
  await phase(page, "reveal");
  await expect(page.locator(".call-headline")).toContainText("Charged twice");
  await expect(page.locator(".call-ticket.failed")).toContainText("$25.98");
  await button(page, "Inspect tests").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("DuplicateCharge");
  const hops = dialog.locator(".test-exchange");
  await expect(hops).toHaveCount(4);
  await expect(hops.nth(2)).toContainText("201");
  await hops.nth(2).locator("summary").click();
  await expect(hops.nth(2).locator("dd").first()).toContainText("B-417-02");
  await expect(hops.nth(3).locator("dd")).toContainText('"charges":2');
  await dialog.locator(".test-event summary").click();
  await expect(dialog.locator(".test-event")).toContainText(
    "payments/DuplicateCharge",
  );
  await expect(dialog.locator(".test-event")).toContainText(
    "4. GET /ledger/B-417",
  );
  await button(page, "Echo").click();
  await expect(dialog).toContainText("Qwen4-35B-FP8");
  await dialog.locator(".test-utterance summary").first().click();
  await dialog.locator(".test-utterance summary").last().click();
  const before = JSON.parse(
    (await dialog.locator("pre").first().textContent())!,
  );
  const after = JSON.parse((await dialog.locator("pre").last().textContent())!);
  expect(before.clue).toBeUndefined();
  expect(after.clue.detail).toContain("One $12.99 charge posted");
  expect(after.success).toBeUndefined();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(button(page, "Inspect tests")).toBeFocused();
});
test("reloading the clue, the receipt and the score replays only this tab’s decisions", async ({
  page,
}) => {
  await page.goto("./#call/lantern");
  await phase(page, "first");
  await pick(page, 0);
  await expect(page.locator(".call-clue")).toContainText("No charge posted");
  await page.reload();
  await phase(page, "final");
  await expect(take(page, 0)).toContainText("First pick");
  await page.keyboard.press("2");
  await phase(page, "reveal");
  await page.reload();
  await phase(page, "reveal");
  await expect(page.locator(".call-ticket.safe")).toContainText("Charge again");
  await expect(
    page.locator(".calls-line").last().locator(".vote-tile").last(),
  ).toHaveClass(/down/);
  await page.keyboard.press("Enter");
  for (const t of [1, 2] as const) {
    await phase(page, "first");
    await pick(page, 1);
    await phase(page, "final");
    await pick(page, 0);
    await phase(page, "reveal");
    await forward(page, t);
  }
  await phase(page, "complete");
  await page.reload();
  await phase(page, "complete");
  await expect(page.locator(".call-headline")).toHaveText("You beat Echo.");
  await expect(page.locator(".final-pair")).toContainText("2/3");
  await button(page, "Blackout, back to menu").click();
  await button(page, "Make the call").click();
  await phase(page, "first");
  await expect(page.locator(".call-clue")).toHaveCount(0);
});
test("double clicks do not skip the clue and help does not cast a vote", async ({
  page,
}) => {
  await page.goto("./#call");
  await phase(page, "first");
  await button(page, "How to play").click();
  await pick(page, 0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await phase(page, "first");
  await expect(button(page, "How to play")).toBeFocused();
  await take(page, 0).dblclick();
  await expect(page.locator(".call-clue")).toBeVisible();
  await phase(page, "final");
  await page.keyboard.press("1");
  await phase(page, "reveal");
  await button(page, "Blackout, back to menu").click();
  await expect(button(page, "Start incident")).toBeVisible();
});
test("the first call runs offline without sending order data", async ({
  page,
  context,
}) => {
  const routes: string[] = [];
  page.on("request", (r) => {
    if (
      r.url().includes("drill.invalid") ||
      r.url().includes("blackout.invalid")
    )
      routes.push(r.url());
  });
  await page.goto("./#menu");
  await expect(button(page, "Make the call")).toBeVisible();
  await context.setOffline(true);
  await button(page, "Make the call").click();
  for (const turn of turns) {
    await phase(page, "first");
    await pick(page, 1);
    await phase(page, "final");
    await pick(page, 0);
    await phase(page, "reveal");
    await forward(page, turn);
  }
  expect(routes).toEqual([]);
  await expect(page.locator(".final-pair")).toBeVisible();
});

test("the printer responds to the sound switch and respects reduced motion", async ({
  page,
}) => {
  const sounds: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname.includes("/sound/")) sounds.push(r.url());
  });
  await page.addInitScript(() => {
    document.addEventListener("animationstart", (e) => {
      if (e.animationName === "feed-receipt" && e.target instanceof HTMLElement)
        e.target.dataset.printed = "yes";
    });
    const original = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.src.endsWith("/sound/print.mp3")) {
        const node = document.documentElement;
        node.dataset.printCues = String(
          Number(node.dataset.printCues ?? 0) + 1,
        );
      }
      return original.call(this);
    };
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("./#call");
  await phase(page, "first");
  expect(sounds).toEqual([]);
  await button(page, "Enable sound").click();
  await pick(page, 0);
  await phase(page, "final");
  await pick(page, 1);
  await phase(page, "reveal");
  await expect(page.locator("[data-printed=yes]")).toHaveCount(2);
  await expect(page.locator("html")).toHaveAttribute("data-print-cues", "1");
  await button(page, "Mute sound").click();
  await forward(page, 0);
  await pick(page, 1);
  await phase(page, "final");
  await pick(page, 1);
  await phase(page, "reveal");
  await expect(page.locator("html")).toHaveAttribute("data-print-cues", "1");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./#call/lantern");
  await page.reload();
  await phase(page, "first");
  await pick(page, 0);
  await phase(page, "final");
  await pick(page, 1);
  await phase(page, "reveal");
  const tickets = page.locator(".call-ticket");
  await expect(tickets).toHaveCount(2);
  expect(
    await tickets.evaluateAll((nodes) =>
      nodes.map((n) => getComputedStyle(n).animationName),
    ),
  ).toEqual(["none", "none"]);
});
test("a cached, altered or unavailable reply cannot pass verification", async ({
  page,
}) => {
  await page.goto("./?source=private#call");
  for (const turn of turns) {
    await phase(page, "first");
    await pick(page, 0);
    await phase(page, "final");
    await pick(page, 1);
    await phase(page, "reveal");
    await forward(page, turn);
  }
  await button(page, "Share this order").click();
  await button(page, "Verify").click();
  const outcome = page.locator(".rerun-result");
  const verify = button(page, "Rerun 6 tests");
  const matching = "**/order/beacon";
  await page.route(matching, (route) => route.abort());
  await verify.click();
  await expect(outcome).toContainText("could not finish");
  await button(page, "Check in this browser").click();
  await expect(outcome).toContainText("All 6 outcomes match");
  await expect(outcome).toContainText("Your browser");
  await page.unroute(matching);
  await page.route(matching, async (route) => {
    const json = await (await route.fetch()).json();
    json.stops[0].test.results[1].value = "$12.99";
    await route.fulfill({
      json,
      headers: { "access-control-allow-origin": "*" },
    });
  });
  await verify.click();
  await expect(outcome).toContainText("differs");
  await page.unroute(matching);
  await verify.click();
  await expect(outcome).toContainText("All 6 outcomes match");
  await expect(outcome).toContainText("Convex");
  await expect(page.locator(".verify-order td.down")).toHaveCount(3);
  await page.locator(".verify-order summary").click();
  await expect(page.locator(".verify-order code")).toHaveText(
    "npm run reproduce -- order beacon",
  );
  await expect(
    page.locator("dialog").evaluate((el) => el.scrollWidth - el.clientWidth),
  ).resolves.toBeLessThanOrEqual(1);
});
test("the player can step through the failed and working branches without changing the score", async ({
  page,
}) => {
  await page.goto("./#try/lantern");
  for (const turn of turns) {
    await phase(page, "first");
    await pick(page, 0);
    await phase(page, "final");
    await pick(page, 1);
    await phase(page, "reveal");
    await forward(page, turn);
  }
  const before = await page.locator(".call-score").innerText();
  await button(page, "Watch delivery").click();
  const dialog = page.getByRole("dialog", { name: "Delivery replay" });
  await expect(dialog).toHaveAttribute("data-playing", "false");
  await expect(button(page, "Play replay")).toBeFocused();
  for (const turn of turns) {
    const check = await testBoth(7, turn);
    for (const n of [1 - check.success, check.success]) {
      const result = check.results[n];
      await expect(dialog.locator("h2")).toHaveText(result.title);
      await expect(dialog.locator(".delivery-figure")).toHaveText(result.value);
      await expect(dialog.locator(".delivery-caption p")).toHaveText(
        result.detail,
      );
      await expect(dialog.locator(".delivery-decision")).toContainText(
        calls[turn].fixes[n].name,
      );
      await expect(dialog.locator(".delivery-picks")).toContainText(
        "You A → B",
      );
      await page.keyboard.press("ArrowRight");
    }
  }
  await expect(dialog).toHaveAttribute("data-outcome", "shipped");
  await expect(dialog.locator(".delivery-picks")).toContainText("You 1/3");
  await expect(dialog.locator(".delivery-picks")).toContainText("Echo 2/3");
  await page.keyboard.press("Home");
  await button(page, "Play replay").click();
  await expect(dialog).toHaveAttribute("data-playing", "true");
  await page.keyboard.press("k");
  await expect(dialog).toHaveAttribute("data-playing", "false");
  await button(page, "Next test").click();
  await expect(dialog).toHaveAttribute("data-frame", "1");
  await button(page, "Previous test").click();
  await expect(dialog).toHaveAttribute("data-frame", "0");
  await button(page, "Close replay").click();
  await expect(button(page, "Watch delivery")).toBeFocused();
  await expect(page.locator(".call-score")).toHaveText(before, {
    useInnerText: true,
  });
});

test("a lost 3D context can still show the delivery, even with one missing shot", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (/island-(checkout|market|docks|departure)/.test(r.url()))
      requests.push(new URL(r.url()).pathname);
  });
  await page.route("**/island-market-down.webp", (route) => route.abort());
  await page.goto("./#call");
  for (const turn of turns) {
    await phase(page, "first");
    await pick(page, 0);
    await phase(page, "final");
    await pick(page, 1);
    await phase(page, "reveal");
    await forward(page, turn);
  }
  expect(requests).toEqual([]);
  await button(page, "Watch delivery").click();
  await page.locator(".city canvas").evaluate((el) => {
    const gl = (el as HTMLCanvasElement).getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  });
  await expect(page.locator(".city")).toHaveAttribute("data-engine", "flat");
  const still = page.locator(".delivery-still");
  await expect(still).toBeVisible();
  await expect(still).toHaveAttribute("src", /island-checkout-down\.webp$/);
  await page.locator(".delivery-sequence button").nth(2).click();
  await expect(still).toHaveAttribute("src", /island-market-down\.webp$/);
  await expect(still).toHaveJSProperty("complete", true);
  await expect(still).toBeHidden();
  await expect(page.locator(".still")).toHaveCSS("opacity", "1");
  await expect(page.locator(".still svg path")).toHaveCount(2);
  await expect(page.locator(".delivery-caption h2")).toHaveText("Still empty");
  await button(page, "Departure").click();
  await expect(still).toBeVisible();
  await expect(still).toHaveAttribute("src", /island-departure\.webp$/);
  await expect(still).toHaveJSProperty("naturalWidth", 1120);
  await button(page, "Close replay").click();
  await expect(still).toHaveCount(0);
  await expect(page.locator(".still svg path")).toHaveCount(3);
  expect(requests).toHaveLength(3);
});
