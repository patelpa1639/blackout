import { test, expect, type Page } from "@playwright/test";
import {
  briefs,
  districts,
  incidentIds,
  type District,
  type Incident,
} from "../game/catalog";

const player = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function menu(page: Page) {
  await page.goto("./");
  await player(page, "All modes").click();
  await expect(player(page, "Start incident")).toBeVisible();
  await page.locator('[data-engine="webgl"],[data-engine="flat"]').waitFor();
}
async function inspect(page: Page, node: District) {
  await page.locator('[data-node="' + node + '"]').click();
  await expect(page.locator(".reading h2")).toHaveText(districts[node].name);
}
async function fix(page: Page, node: District) {
  await inspect(page, node);
  await player(page, districts[node].action).click();
  await expect(page.locator(".reading")).toHaveCount(0);
}
async function close(page: Page) {
  await player(page, "Close dialog").click();
}
async function start(page: Page) {
  await menu(page);
  await player(page, "Start incident").click();
  await expect(page.locator(".first-look")).toBeVisible();
}
const paths: Record<Incident, District[]> = {
  checkout: ["payments"],
  stock: ["cache"],
  queue: ["workers"],
  detour: ["gateway", "payments"],
  replica: ["database", "cache"],
  midnight: ["gateway", "payments", "workers"],
};
test("six incidents, evidence, rescue and replay", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await start(page);
  for (const id of incidentIds) {
    await expect(page.locator(".brief h1")).toHaveText(briefs[id].title);
    const bounds = await page
      .locator(".pin")
      .evaluateAll((list) =>
        list.map((n) => n.getBoundingClientRect().toJSON()),
      );
    for (const [i, a] of bounds.entries()) {
      for (const b of bounds.slice(i + 1))
        expect(
          a.right <= b.left ||
            a.left >= b.right ||
            a.bottom <= b.top ||
            a.top >= b.bottom,
        ).toBeTruthy();
    }
    if (id === "checkout") {
      await page.locator(".trace-row").click();
      await expect(
        page.getByText("Sentry · PaymentContractError"),
      ).toBeVisible();
      await close(page);
    }
    for (const node of paths[id]) await fix(page, node);
    await expect(page.locator(".outcome h1")).toHaveText("Power restored");
    await expect(page.locator(".pin.ok")).toHaveCount(5);
    if (id !== "midnight") await player(page, "Next incident").click();
  }
  await player(page, "Replay").click();
  await expect(page.locator(".frame")).toContainText("Order test failed");
  await player(page, "Next event").click();
  await expect(page.locator(".frame")).toContainText("inspected");
  await player(page, "Back to results").click();
  await player(page, "Proof").click();
  await expect(page.getByText("Order B-417 reached dispatch.")).toBeVisible();
  await close(page);
  await player(page, "Blackout, back to menu").click();
  await expect(page.getByText("6 of 6 restored")).toBeVisible();
  expect(errors).toEqual([]);
});
test("teammates share inspections and repairs, a friend gets a fresh challenge", async ({
  page,
  browser,
}) => {
  await start(page);
  const peer = await browser.newPage({
    viewport: { width: 375, height: 812 },
    reducedMotion: "reduce",
  });
  try {
    await peer.goto(page.url());
    await expect(peer.locator(".first-look")).toBeVisible();
    await page.getByRole("button", { name: /^Invite / }).click();
    await expect(page.locator(".occupied")).toHaveCount(2);
    await close(page);
    await inspect(peer, "database");
    await expect(page.locator(".history")).toContainText(
      "Fox inspected Database",
    );
    await page.reload();
    await expect(page.locator(".history")).toContainText("Kite");
    await fix(peer, "database");
    await expect(page.locator(".penalized")).toContainText("30 seconds lost");
    await fix(page, "payments");
    await expect(peer.locator(".win")).toBeVisible();
    await player(page, "Challenge").click();
    await expect(page.locator("dialog h2")).toHaveText("Challenge a friend");
    const previous = page.url();
    await peer.goto(previous.replace("#room/", "#challenge/"));
    await player(peer, "Accept challenge").click();
    await expect(peer).not.toHaveURL(previous);
    await expect(peer.locator(".race-bar")).toContainText("Challenger");
    await fix(peer, "payments");
    await expect(peer.locator(".rival-result")).toContainText(
      "Beat Challenger",
    );
  } finally {
    await peer.close();
  }
});
test("practice, typed commands and keyboard path", async ({ page }) => {
  await menu(page);
  await player(page, "Choose incident").click();
  await player(page, "Practice").click();
  await page.locator(".mission-row").first().click();
  await expect(page.locator(".stats")).toContainText("10 tries left");
  await player(page, "Voice").click();
  await page.getByLabel("Your command").fill("inspect cache");
  await page.locator("dialog form button").click();
  await expect(page.locator(".reading h2")).toHaveText("Cache");
  await page.locator(".repair").click();
  await expect(page.locator(".stats")).toContainText("9 tries left");
  await page.keyboard.press("2");
  await expect(page.locator(".reading h2")).toHaveText("Payments");
  await page.keyboard.press("Enter");
  await expect(page.locator(".win")).toBeVisible();
});
test("invalid room recovers into local play", async ({ page }) => {
  await page.goto("./#room/missing");
  await player(page, "Play solo").click();
  await expect(page.locator(".first-look")).toBeVisible();
  await expect(page).toHaveURL(/#solo/);
  await fix(page, "payments");
  await page.reload();
  await expect(page.locator(".win")).toBeVisible();
  await expect(player(page, "Invite crew")).toHaveCount(0);
});
test("help, sound, flat view, race and replay proof", async ({ page }) => {
  await menu(page);
  await player(page, "How to play").click();
  await player(page, "Got it").click();
  await player(page, "Enable sound").click();
  await player(page, "Mute sound").click();
  await player(page, "Settings").click();
  await page.getByLabel("City detail").selectOption("flat");
  await player(page, "Done").click();
  await expect(page.locator(".city")).toHaveAttribute("data-engine", "flat");
  await player(page, "Race Echo").click();
  await page.locator(".mission-row").nth(1).click();
  await expect(page.locator(".race-bar")).toContainText("Echo");
  await fix(page, "cache");
  await expect(page.locator(".rival-result")).toContainText("Echo");
  await player(page, "Replay").click();
  await player(page, "Order trace").click();
  await expect(page.getByText("Sentry · StockMismatch")).toBeVisible();
});

test("number keys move focus to the new repair and shortcuts can be disabled", async ({
  page,
}) => {
  await start(page);
  await player(page, "Settings").click();
  await page.getByLabel("Keyboard shortcuts").uncheck();
  await player(page, "Done").click();
  await page.keyboard.press("2");
  await expect(page.locator(".reading")).toHaveCount(0);
  await player(page, "Settings").click();
  await page.getByLabel("Keyboard shortcuts").check();
  await player(page, "Done").click();
  await page.locator(".audio").focus();
  await page.keyboard.press("2");
  await expect(page.locator(".repair")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".win")).toBeVisible();
});

test("a replay can branch, finish in fewer moves and return to the untouched original", async ({
  page,
  browser,
}) => {
  await menu(page);
  await player(page, "Choose incident").click();
  await page.locator(".mission-row").nth(4).click();
  await expect(page.locator(".first-look")).toBeVisible();
  await fix(page, "database");
  await fix(page, "workers");
  await fix(page, "cache");
  await expect(page.locator(".score")).toContainText("3 repairs");
  const source = page.url();
  const originalScore = await page.locator(".score").textContent();
  await player(page, "Replay").click();
  await player(page, "Next event").click();
  await player(page, "Next event").click();
  await expect(page.locator(".frame")).toContainText("Read from primary");
  await player(page, "Practice from here").click();
  await expect(page.locator(".stats")).toContainText("Rewind");
  await expect(page.locator(".brief")).toContainText("Rewound to test 2");
  await expect(page).not.toHaveURL(source);
  const target = page.url();
  await page.reload();
  await expect(page.locator(".stats")).toContainText("10 tries left");
  await fix(page, "cache");
  await expect(page.locator(".outcome")).toContainText("one fewer repair");
  await player(page, "Compare repairs").click();
  await expect(page.locator(".route-steps").first().locator("li")).toHaveCount(
    2,
  );
  await expect(page.locator(".route-steps").last().locator("li")).toHaveCount(
    1,
  );
  const reviewer = await browser.newPage({ reducedMotion: "reduce" });
  try {
    await reviewer.goto(target);
    await expect(reviewer.locator(".win")).toBeVisible();
    await expect(player(reviewer, "Previous results")).toHaveCount(0);
    await expect(reviewer.locator(".outcome")).toContainText(
      "one fewer repair",
    );
  } finally {
    await reviewer.close();
  }
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Previous results" })
    .click();
  await expect(page).toHaveURL(source);
  await expect(page.locator(".score")).toHaveText(originalScore!);
});
test("a solo replay can be retried and its result recovered", async ({
  page,
}) => {
  await page.goto("./#room/unavailable");
  await player(page, "Play solo").click();
  await fix(page, "cache");
  await fix(page, "payments");
  await player(page, "Replay").click();
  await player(page, "Practice from here").click();
  await expect(page.locator(".stats")).toContainText("Rewind");
  await fix(page, "payments");
  await expect(page.locator(".outcome")).toContainText("one fewer repair");
  await player(page, "Previous results").click();
  await expect(page.locator(".score")).toContainText("2 repairs");
  await expect(page.locator(".stats")).toContainText("Time left");
});

test("a lost graphics context keeps the same case, trace and actionable controls", async ({
  page,
}) => {
  await start(page);
  const original = page.url();
  await page.locator(".city canvas").evaluate((canvas) => {
    const gl = (canvas as HTMLCanvasElement).getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  });
  await expect(page.locator(".city")).toHaveAttribute("data-engine", "flat");
  await expect(page.locator(".still path.down")).toHaveCount(1);
  await expect(page.locator(".still path")).toHaveCount(3);
  await expect(page.locator(".outage")).toBeVisible();
  await fix(page, "payments");
  await expect(page.locator(".win")).toBeVisible();
  await expect(page).toHaveURL(original);
  await expect(page.locator(".still path.ok")).toHaveCount(4);
  await expect(page.locator(".outage")).toHaveCount(0);
});

test("a custom blackout has live standings, shared discoveries and separate competitors", async ({
  page,
  browser,
}) => {
  await menu(page);
  await player(page, "Break the city").click();
  await expect(player(page, "Create challenge")).toBeDisabled();
  await page.locator("[data-node=database]").click();
  await expect(page.locator("[data-switch=cache]")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".preview-test")).toContainText("200 · /catalog");
  await page.locator("[data-switch=payments]").click();
  await expect(page.locator(".preview-test")).toContainText("3 faults");
  await player(page, "Create challenge").click();
  await expect(page).toHaveURL(/#board\//);
  await expect(page.locator(".standings")).toContainText(
    "No successful deliveries",
  );
  await expect(page.locator(".echo-pace")).toContainText("Recorded Echo");
  await expect(page.locator(".standings li")).toHaveCount(0);
  const link = page.url();
  const playerOne = await browser.newPage({ reducedMotion: "reduce" });
  const teammate = await browser.newPage({ reducedMotion: "reduce" });
  try {
    await playerOne.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          async writeText(value: string) {
            document.body.dataset.result = value;
          },
        },
      });
    });
    await playerOne.goto(link);
    await player(playerOne, "Start challenge").click();
    await expect(playerOne.locator(".pin.unknown")).toHaveCount(5);
    await expect(page.locator(".board-stats")).toContainText("1 crew");
    await teammate.goto(playerOne.url());
    await inspect(teammate, "database");
    await expect(playerOne.locator(".pin.unknown")).toHaveCount(4);
    await expect(playerOne.locator("[data-node=database] small")).toContainText(
      "Fox",
    );
    await fix(teammate, "database");
    await fix(playerOne, "cache");
    await fix(playerOne, "payments");
    await expect(page.locator(".standings li")).toContainText("2 players");
    await expect(page.locator(".board-stats")).toContainText("1 restored");
    await expect(page.locator(".standings li")).toHaveCount(1);
    await expect(page.locator(".standings li")).not.toContainText("Echo");
    await player(playerOne, "Standings").click();
    await expect(playerOne.locator(".standings .mine")).toContainText("Crew 1");
    await player(playerOne, "Copy result and challenge").click();
    const result = await playerOne.locator("body").getAttribute("data-result");
    expect(result).toContain("Crew 1 restored Port Meridian in ");
    expect(result).toContain(
      await playerOne.locator(".standings .mine time").innerText(),
    );
    expect(result?.split(" ").at(-1)).toEqual(link);
    expect(result).not.toContain("#room/");
    const viewer = await browser.newPage({ reducedMotion: "reduce" });
    try {
      await viewer.goto(playerOne.url());
      await player(viewer, "Standings").click();
      await expect(viewer.locator(".standings li")).toContainText("Crew 1");
      await expect(viewer.locator(".standings .mine")).toHaveCount(0);
      await expect(player(viewer, "Copy result and challenge")).toHaveCount(0);
    } finally {
      await viewer.close();
    }
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Start challenge" })
      .click();
    await expect(page).not.toHaveURL(playerOne.url());
    await expect(page.locator(".race-bar")).toContainText("Crew 2");
    await expect(page.locator(".pin.unknown")).toHaveCount(5);
    await fix(page, "cache");
    await expect(page.locator(".penalized")).toContainText("30 seconds lost");
    await fix(page, "database");
    await fix(page, "cache");
    await fix(page, "payments");
    await expect(playerOne.locator(".standings li")).toHaveCount(2);
    await expect(playerOne.locator(".standings li").last()).toContainText(
      "Crew 2",
    );
    await player(page, "Replay").click();
    await expect(page.locator(".pin.unknown")).toHaveCount(5);
    await player(page, "Next event").click();
    await expect(page.locator(".pin.unknown")).toHaveCount(4);
    await player(page, "Practice from here").click();
    await expect(page.locator(".stats")).toContainText("Rewind");
    await expect(page.locator(".race-bar")).toHaveCount(0);
    await expect(playerOne.locator(".board-stats")).toContainText("2 crews");
  } finally {
    await playerOne.close();
    await teammate.close();
  }
});

test("proof groups repeated issues and repeats a test without sharing a room identifier", async ({
  page,
  request,
}) => {
  await start(page);
  await fix(page, "database");
  await page.locator(".trace-row").click();
  await expect(page.locator(".repeats")).toContainText("2 tests");
  await page.getByText("Event breadcrumbs").click();
  await expect(page.locator(".event-detail")).toContainText(
    "payments/PaymentContractError",
  );
  const testUrl = await page
    .getByRole("link", { name: "Run this test again" })
    .getAttribute("href");
  expect(new URL(testUrl!).pathname).toBe("/trial/checkout");
  expect(new URL(testUrl!).search).toBe("?fix=database");
  const response = await request.get(testUrl!);
  expect(response.status()).toBe(500);
  expect((await response.json()).issue.type).toBe("PaymentContractError");
  await page.getByText("Reproduce locally").click();
  await expect(page.locator(".reproduction code")).toHaveText(
    "npm run reproduce -- checkout database",
  );
  await close(page);
  await fix(page, "payments");
  await player(page, "Proof").click();
  await page.getByText("Resolved Sentry issues", { exact: false }).click();
  await expect(page.locator(".issue-groups button")).toContainText("2 events");
  await page.locator(".issue-groups button").click();
  await expect(page.locator(".stepper")).toContainText("Test 2 / 3");
});
