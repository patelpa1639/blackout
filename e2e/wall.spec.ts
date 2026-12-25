import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { districts, type District } from "../game/catalog";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function repair(page: Page, node: District) {
  await page.locator("[data-node=" + node + "]").click();
  await button(page, districts[node].action).click();
  await expect(page.locator(".reading")).toHaveCount(0);
}
async function popup(page: Page, name: string) {
  const child = page.context().waitForEvent("page");
  await page.getByRole("link", { name, exact: true }).click();
  return child;
}

test("the race board follows an independent crew, survives disconnection and matches the verified result", async ({
  page,
}) => {
  await page.goto("./?from=private#menu");
  await button(page, "Break the city").click();
  await page.locator("[data-switch=database]").click();
  await button(page, "Create challenge").click();
  await expect(page.locator(".wall-link")).toBeVisible();
  const join = page.url().replace("?from=private", "");
  const view = join.replace("#board/", "#wall/");
  const screen = await popup(page, "Open live race board");
  await expect(screen).toHaveURL(view);
  await expect(screen.locator(".wall-title h1")).toHaveText("Birch outage");
  await expect(screen.locator(".race-runs")).toContainText(
    "Waiting for the first crew",
  );
  await expect(screen.locator(".wall-title dd")).toHaveText(["0", "0", "Open"]);
  await expect(
    screen.getByRole("img", { name: "Challenge QR code" }),
  ).toHaveCount(0);
  const player = await popup(screen, "Play challenge");
  await expect(player).toHaveURL(join);
  await expect(button(player, "Start challenge")).toBeVisible();
  await expect(screen.locator(".wall-title dd").first()).toHaveText("0");
  let disconnected = false;
  const sockets: WebSocketRoute[] = [];
  await screen.routeWebSocket(/\/sync(?:\?|$)/, (socket) => {
    if (disconnected) return socket.close();
    socket.connectToServer();
    sockets.push(socket);
  });
  await screen.reload();
  await expect(screen.locator(".cast-live")).toHaveText("Live board");
  await button(player, "Start challenge").click();
  await expect(screen.locator(".lane-progress")).toHaveAccessibleName(
    "1 of 4 checks passed. Stopped at Stock.",
  );
  await expect(screen.locator(".race-runs li")).toContainText("Crew 1");
  await expect(screen.locator(".lane-name small")).toHaveText("Test 1");
  await expect(screen.getByRole("timer")).toHaveText(/^0[45]:\d\d$/);
  await expect(screen.locator("body")).not.toContainText("database");
  await expect.poll(() => sockets.length).toBeGreaterThan(0);
  disconnected = true;
  await sockets.at(-1)!.close();
  await expect(screen.locator(".cast-live")).toHaveText("Reconnecting");
  await expect(screen.getByRole("timer")).toHaveText("--:--");
  await repair(player, "cache");
  await expect(player.locator(".penalized")).toContainText("30 seconds lost");
  await expect(screen.locator(".lane-name small")).toHaveText("Test 1");
  disconnected = false;
  await expect(screen.locator(".cast-live")).toHaveText("Live board", {
    timeout: 15000,
  });
  await expect(screen.locator(".lane-name small")).toHaveText("Test 2 +30s");
  await expect(screen.getByRole("timer")).toHaveText(/^04:[0-3]\d$/);
  await repair(player, "database");
  await expect(screen.locator(".lane-name small")).toHaveText("Test 3 +30s");
  await repair(player, "cache");
  await expect(screen.locator(".race-runs")).toContainText(
    "The course is clear",
  );
  await expect(screen.locator(".race-wins li")).toHaveCount(1);
  await expect(screen.locator(".race-wins li")).toContainText("Crew 1");
  await expect(screen.getByRole("img", { name: "1 player" })).toBeVisible();
  await expect(page.locator(".standings li")).toHaveCount(1);
  const time = await page.locator(".standings time").innerText();
  await expect(screen.locator(".race-wins .race-clock")).toHaveText(time);
  await expect(screen.locator(".wall-title dd")).toHaveText(["1", "1", time]);
  for (const [width, height] of [
    [320, 568],
    [412, 892],
    [768, 1024],
    [1024, 768],
    [1366, 768],
  ]) {
    await screen.setViewportSize({ width, height });
    await expect(screen.locator(".wall-nav .wordmark")).toBeVisible();
    expect(
      await screen.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await button(screen, "Blackout, back to menu").click();
  await expect(screen.locator(".landing")).toBeVisible();
  await expect(player.locator(".win")).toBeVisible();
});

test("a daily board link opens the same dated challenge without joining it", async ({
  page,
}) => {
  await page.goto("./#daily");
  await button(page, "Standings").click();
  const link = await page.locator(".wall-link").getAttribute("href");
  expect(link).toMatch(/#wall\/[a-z0-9]+$/);
  await page.goto(link!);
  await expect(page.locator(".wall-title .eyebrow")).toContainText(
    "Daily outage",
  );
  await expect(page.locator(".wall-join .primary")).toHaveAttribute(
    "href",
    link!.replace("#wall/", "#board/"),
  );
  await expect(page.locator(".pin")).toHaveCount(0);
});
