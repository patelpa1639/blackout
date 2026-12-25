import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const press = (page: Page, name: string) => button(page, name).click();

async function setup(page: Page) {
  await page.goto("./?ref=private#menu");
  await press(page, "Break the city");
  await page.locator("[data-switch=gateway]").click();
  await page.getByRole("checkbox", { name: /Start crews together/ }).check();
  await press(page, "Create group race");
  await expect(button(page, "Waiting for a crew")).toBeDisabled();
  await expect(page.locator(".group-start")).toContainText("0/8 crews");
  const board = page.url().replace("?ref=private", "");
  expect(board).toMatch(/#board\/[a-z0-9]+$/);
  const wall = await page.locator(".wall-link").getAttribute("href");
  expect(wall).toBe(board.replace("#board/", "#wall/"));
  return { board, wall: wall! };
}
async function finish(page: Page) {
  await page.locator("[data-node=gateway]").click();
  await page.locator(".repair").click();
  await expect(page.locator(".win")).toBeVisible();
}

test("a group start releases multiple crews with one countdown and keeps the board open for rematches", async ({
  page,
  context,
}) => {
  const { board, wall } = await setup(page);
  const display = await context.newPage();
  await display.goto(wall);
  await expect(display.locator(".crew-slots li")).toHaveCount(8);
  await expect(display.locator(".group-clock b")).toHaveText("--:--");
  const captain = await context.newPage();
  await captain.goto(board);
  await press(captain, "Race setup");
  await expect(captain.locator(".group-start button")).toHaveCount(0);
  await captain
    .getByRole("dialog")
    .getByRole("button", { name: "Enter race" })
    .click();
  await expect(captain.locator(".assembly")).toContainText("Crew 1");
  await expect(captain.locator(".group-start")).toContainText("Auto in");
  await expect(captain.locator(".assembly .primary")).toHaveCount(0);
  await expect(captain.locator(".stats, .pin")).toHaveCount(0);
  const fox = await context.newPage();
  await fox.goto(captain.url());
  await press(fox, "I’m ready");
  await expect(captain.locator(".crew-grid")).toContainText("Ready");
  const second = await context.newPage();
  await second.goto(board);
  await press(second, "Enter race");
  await expect(second.locator(".assembly")).toContainText("Crew 2");
  await expect(display.locator(".crew-slots .entered")).toHaveText([
    "Crew 1",
    "Crew 2",
  ]);
  await expect(display.locator(".lane-progress")).toHaveCount(0);
  // Reload the organizer and one crew. Neither loses its role or starts early.
  await page.reload();
  await press(page, "Race setup");
  await expect(page.locator(".group-start")).toContainText("2/8 crews");
  await second.reload();
  await expect(second.locator(".assembly")).toContainText("Crew 2");
  await expect(second.locator(".group-start button")).toHaveCount(0);
  await press(page, "Start 5s countdown");
  await expect(display.locator(".group-clock b")).toHaveText(/^[1-5]$/);
  await expect(page.locator(".group-start")).toContainText("Starts in");
  await expect(fox.locator(".group-start")).toContainText("Starts in");
  await expect(second.locator(".group-start")).toContainText("Starts in");
  await expect(captain.locator(".pin")).toHaveCount(0);
  await expect(display.locator(".lane-progress")).toHaveCount(2, {
    timeout: 13000,
  });
  for (const member of [captain, fox, second]) {
    await expect(member.locator(".assembly")).toHaveCount(0);
    await expect(member.locator(".pin.unknown")).toHaveCount(5);
  }
  await finish(fox);
  await expect(captain.locator(".win")).toBeVisible();
  await finish(second);
  await expect(display.locator(".race-wins li")).toHaveCount(2);
  await expect(page.locator(".standings li")).toHaveCount(2);
  await expect(page.locator(".standings")).toContainText("2 players");
  await press(second, "Race again");
  await expect(second.locator(".pin.unknown")).toHaveCount(5);
  await expect(display.locator(".lane-name")).toContainText("Crew 3");
  await finish(second);
  await expect(display.locator(".race-wins li")).toHaveCount(3);
});

test("the organizer can join the first crew and start the race in the ready room", async ({
  page,
  context,
}) => {
  const { board } = await setup(page);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Enter race" })
    .click();
  await expect(page.locator(".assembly")).toContainText("Crew 1");
  const guest = await context.newPage();
  await guest.goto(board);
  await press(guest, "Enter race");
  await expect(guest.locator(".assembly")).toContainText("Crew 2");
  await expect(guest.locator(".group-start button")).toHaveCount(0);
  await page.reload();
  const start = button(page, "Start 5s countdown");
  await expect(start).toBeEnabled();
  await start.click();
  await expect(guest.locator(".group-start")).toContainText("Starts in");
  await expect(page.locator(".pin.unknown")).toHaveCount(5, { timeout: 13000 });
  await finish(page);
  await finish(guest);
  await press(guest, "Standings");
  await expect(guest.locator(".standings li")).toHaveCount(2);
});

test("a keyboard host and a disconnected captain recover the same race even with different device clocks", async ({
  page,
  context,
}) => {
  const wires = async (p: Page) => {
    let closed = false;
    let drop: (() => Promise<void>) | undefined;
    await p.routeWebSocket(/\/sync(?:\?|$)/, (socket) => {
      if (closed) return socket.close();
      socket.connectToServer();
      drop = () => socket.close();
    });
    return {
      block: async () => {
        await expect.poll(() => !!drop).toBe(true);
        closed = true;
        await drop!();
      },
      restore: () => {
        closed = false;
      },
    };
  };
  const org = await wires(page);
  const { board } = await setup(page);
  const captain = await context.newPage();
  const crew = await wires(captain);
  await captain.addInitScript(() => {
    const read = Date.now;
    Date.now = () => read() + 10 * 60 * 1000;
  });
  await captain.goto(board);
  await button(captain, "Enter race").press("Enter");
  await expect(captain.locator(".assembly .group-start")).toContainText(
    "Auto in 0",
  );
  const start = button(page, "Start 5s countdown");
  await expect(start).toBeEnabled();
  await org.block();
  await expect(page.locator(".group-start [role=timer]")).toHaveText(
    "Reconnecting",
  );
  await expect(start).toBeDisabled();
  org.restore();
  await expect(start).toBeEnabled({ timeout: 15000 });
  await start.press("Enter");
  await expect(captain.locator(".group-start [role=timer]")).toHaveText(
    /^Starts in [1-5]$/,
  );
  await crew.block();
  await expect(captain.locator(".group-start [role=timer]")).toHaveText(
    "Reconnecting",
  );
  await expect(page.locator(".standings")).toContainText("1 crew", {
    timeout: 12000,
  });
  await expect(captain.locator(".pin")).toHaveCount(0);
  crew.restore();
  await expect(captain.locator(".pin.unknown")).toHaveCount(5, {
    timeout: 16000,
  });
  await expect(captain.locator(".stats")).toContainText(/0[45]:/);
  await finish(captain);
  await expect(page.locator(".standings li")).toHaveCount(1);
});
