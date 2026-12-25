import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const press = (page: Page, name: string) => button(page, name).click();
const watchTab = (page: Page) =>
  page.getByRole("link", { name: "Watch in a new tab" });

test("a watch link follows the live crew without taking a seat and can branch only a practice replay", async ({
  page,
  browser,
}) => {
  await page.goto("./?utm_source=demo#menu");
  await press(page, "Play together");
  await page
    .locator("dialog")
    .getByRole("button", { name: "Race Echo" })
    .click();
  await page.locator(".mission-row").nth(4).click();
  await expect(page.locator(".assembly")).toContainText("Afterimage");
  const room = page.url();
  await press(page, "Watch only");
  await expect(watchTab(page)).toBeVisible();
  const url = (await watchTab(page).getAttribute("href"))!;
  expect(url).toMatch(/#watch\/[a-z0-9]+\?echo$/);
  expect(url).not.toContain("utm_source");
  expect(url).not.toContain(room.split("/").at(-1)!.split("?")[0]);
  const viewer = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  try {
    await viewer.goto(url);
    await expect(viewer.locator(".assembly")).toContainText(
      "Waiting for the host",
    );
    await expect(viewer.locator(".occupied")).toHaveCount(1);
    await expect(viewer.locator(".crew-links")).toHaveCount(0);
    await expect(button(viewer, "Start together")).toHaveCount(0);
    await expect(button(viewer, "I’m ready")).toHaveCount(0);
    await viewer.reload();
    await expect(viewer.locator(".assembly")).toContainText("Race Echo");
    await expect(page.locator(".occupied")).toHaveCount(1);
    await press(page, "Join crew");
    await expect(
      page.getByRole("link", { name: "Open a second seat in a new tab" }),
    ).toHaveAttribute(
      "href",
      room.split("?utm")[0] + "#room/" + room.split("#room/")[1],
    );
    await press(page, "Start together");
    await expect(viewer.locator(".first-look")).toContainText(
      "Following the crew",
    );
    await expect(viewer.locator(".race-bar")).toContainText("Echo");
    await page.locator("[data-node=database]").click();
    await expect(viewer.locator(".reading h2")).toHaveText("Database");
    await expect(viewer.locator(".following")).toContainText("Kite");
    await expect(viewer.locator("[data-node=database]")).toHaveAccessibleName(
      /Database\s+Kite\s+Degraded/,
    );
    await expect(viewer.locator(".repair")).toHaveCount(0);
    await expect(viewer.locator(".brief")).toContainText("Watching");
    await viewer.locator("[data-node=cache]").click();
    await expect(viewer.locator(".reading h2")).toHaveText("Cache");
    await viewer.keyboard.press("v");
    await expect(viewer.locator("dialog")).toHaveCount(0);
    await press(viewer, "Follow the crew");
    await expect(viewer.locator(".reading h2")).toHaveText("Database");
    await press(viewer, "Watching, open crew activity");
    await expect(viewer.locator(".occupied")).toHaveCount(1);
    await expect(viewer.locator(".event-list")).not.toContainText(
      "inspected Cache",
    );
    await press(viewer, "Close dialog");
    await press(page, "Read from primary");
    await expect(viewer.locator(".brief")).toContainText("source is fixed");
    await page.getByRole("button", { name: /^Invite / }).click();
    await press(page, "Watch only");
    await expect(watchTab(page)).toHaveAttribute("href", url);
    await press(page, "Close dialog");
    await page.locator("[data-node=cache]").click();
    await expect(viewer.locator(".reading h2")).toHaveText("Cache");
    await press(page, "Refresh cache");
    await expect(viewer.locator(".win")).toBeVisible();
    await expect(button(viewer, "Challenge")).toHaveCount(0);
    await press(viewer, "Share replay");
    await expect(viewer.locator("dialog")).toContainText("Share the replay");
    await press(viewer, "Close dialog");
    await press(viewer, "Replay");
    await press(viewer, "Practice from here");
    await expect(viewer.locator(".stats")).toContainText("Rewind");
    await expect(viewer).not.toHaveURL(room);
    await viewer.locator("[data-node=database]").click();
    await press(viewer, "Read from primary");
    await expect(viewer.locator(".brief")).toContainText("source is fixed");
    await viewer.locator("[data-node=cache]").click();
    await press(viewer, "Refresh cache");
    await press(viewer, "Previous results");
    await expect(viewer).toHaveURL(url);
    await expect(viewer.locator(".win")).toBeVisible();
    await expect(page.locator(".win")).toBeVisible();
    await expect(page).toHaveURL(room);
  } finally {
    await viewer.close();
  }
});
test("four crew names stay clear of touch targets on a small phone", async ({
  page,
  context,
}) => {
  // Other tabs can use the flat map. The phone still exercises the live renderer.
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./#menu");
  await press(page, "Play together");
  await page.locator(".mission-row").nth(4).click();
  await expect(page.locator(".assembly")).toBeVisible();
  const url = page.url();
  const players = [];
  for (let i = 0; i < 3; i++) {
    const tab = await context.newPage();
    await tab.addInitScript(() =>
      localStorage.setItem("blackout:v2:display", "flat"),
    );
    await tab.goto(url);
    await expect(tab.locator(".assembly .occupied")).toHaveCount(i + 2);
    players.push(tab);
  }
  await press(page, "Watch only");
  const spectator = await context.newPage();
  await spectator.setViewportSize({ width: 320, height: 568 });
  await spectator.goto((await watchTab(page).getAttribute("href"))!);
  await expect(spectator.locator(".occupied")).toHaveCount(4);
  await press(page, "Start together");
  await page.locator(".first-look").waitFor();
  const four = [page, ...players];
  await Promise.all(
    four.map((p, i) =>
      p
        .locator(
          "[data-node=" + ["payments", "database", "workers", "cache"][i] + "]",
        )
        .click(),
    ),
  );
  await expect(spectator.locator(".pin small")).toHaveCount(4);
  const fit = async (p: Page) => {
    await expect
      .poll(() =>
        p.evaluate(() => {
          const nodes = [
            ...document.querySelectorAll(".pin,.pin small,.header,.history"),
          ];
          const bounds = nodes.map((el) => el.getBoundingClientRect());
          const issues: string[] = [];
          bounds.forEach((a, i) => {
            if (a.left < 0 || a.right > innerWidth || a.top < 0)
              issues.push("Outside " + nodes[i].textContent);
            for (let j = i + 1; j < bounds.length; j++) {
              const b = bounds[j];
              if (
                Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
              )
                issues.push(
                  nodes[i].textContent + " overlaps " + nodes[j].textContent,
                );
            }
          });
          return issues;
        }),
      )
      .toEqual([]);
  };
  await fit(spectator);
  await fit(page);
  await Promise.all(four.map((p) => p.locator("[data-node=database]").click()));
  await expect(spectator.locator("[data-node=database] small")).toHaveText(
    "Kite +3",
  );
  await expect(spectator.locator("[data-node=database]")).toHaveAccessibleName(
    /Kite.*Fox.*Lynx.*Owl/,
  );
  await fit(spectator);
});
