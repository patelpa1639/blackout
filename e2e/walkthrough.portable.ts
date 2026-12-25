import { AxeBuilder } from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import { copyFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

async function checkLabels(page: Page) {
  if (page.context().browser()?.browserType().name() !== "chromium") return;
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
}
async function practice(page: Page) {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("websocket", () => problems.push("WebSocket"));
  page.on("console", (m) => {
    if (/content.security.policy/i.test(m.text()))
      problems.push(m.text().slice(0, 120));
  });
  page.on("request", (r) => {
    if (!/^(?:file|about|data|blob):/.test(r.url())) problems.push(r.url());
  });
  page.setDefaultTimeout(6500);
  await page.context().setOffline(true);
  const file = test.info().outputPath("My first order #1.html");
  await copyFile("release/Blackout-Guide.html", file);
  await page.goto(pathToFileURL(file).href);
  const game = page.frameLocator("iframe");
  const cue = page.locator("#task");
  const first = game.locator(".opening-choices button");
  const choice = async (n: number) =>
    game.locator("button.call-choice").nth(n).press("Enter");
  const advance = () => game.locator(".reveal-actions .primary").press("Enter");
  const press = (name: string) =>
    game.getByRole("button", { name, exact: true }).click();
  await expect(first.first()).toBeVisible();
  return { problems, game, cue, first, choice, advance, press };
}

test("the guide follows both real orders while offline, including the alternative experiment", async ({
  page,
}) => {
  const { problems, game, cue, first, choice, advance, press } =
    await practice(page);
  await checkLabels(page);
  await first.nth(1).click();
  await expect(cue).toContainText("Switch to A");
  await expect(game.locator(".call-clue")).toContainText(
    "One $12.99 charge posted",
  );
  await choice(0);
  await expect(cue).toContainText("What if?");
  await press("What if?");
  await expect(page.locator("#tip")).toHaveText("Change one clue.");
  await press("B Charge again");
  await expect(page.locator("#tip")).toHaveText("Same fix, different cost.");
  await press("Reuse the original payment ID");
  await expect(page.locator("#tip")).toHaveText("One ID, no extra charge.");
  await press("Try rapid taps");
  await expect(cue).toHaveText("Try 7 at once");
  await press("7 at once");
  await expect(game.locator(".tap-bill").last()).toContainText("$103.92");
  await expect(cue).toHaveText("Try Closed unpaid");
  await press("Closed unpaid");
  await expect(cue).toHaveText("Back to your order");
  await press("Back to your order");
  await expect(cue).toHaveText("Replay votes");
  await game.locator(".vote-open").click();
  await expect(page.locator("#tip")).toHaveText("Follow the switches.");
  await expect(game.locator(".vote-impact")).toContainText("$272.79");
  await press("First");
  await expect(game.getByRole("slider")).toHaveValue("0");
  await press("Final");
  await press("Back to your order");
  await expect(cue).toHaveText("Next · Market");
  await press("Inspect tests");
  await expect(page.locator("#tip")).toHaveText("Check the evidence.");
  await press("Close dialog");
  await advance();
  for (const correct of [1, 1]) {
    await expect(cue).toContainText("Pick A or B");
    await choice(0);
    await expect(cue).toContainText("Switch to B");
    await choice(correct);
    await advance();
  }
  await expect(cue).toHaveText("Watch delivery");
  await game.locator(".watch-delivery").click();
  await expect(page.locator("#tip")).toHaveText("The whole journey.");
  await press("Close replay");
  await expect(cue).toHaveText("Play the flip side");
  await press("Play the flip side");
  for (const answer of [1, 0, 0]) {
    await expect(cue).toContainText("Pick A or B");
    await choice(answer);
    await expect(cue).toContainText("Keep " + (answer ? "B" : "A"));
    await choice(answer);
    await advance();
  }
  await expect(cue).toHaveText("Compare orders");
  await press("Compare orders");
  await expect(page.locator("#tip")).toHaveText("What changed?");
  expect(problems).toEqual([]);
});
test("a missed choice stays missed until a deliberate restart", async ({
  page,
}) => {
  const { game, problems, cue, first, choice } = await practice(page);
  await first.first().click();
  await expect(cue).toContainText("Keep A");
  await page.getByText("Hide guide", { exact: true }).click();
  await choice(1);
  await expect(game.locator(".call-headline.missed")).toBeVisible();
  await page.getByText("Show guide", { exact: true }).click();
  await expect(page.locator("#explain")).toContainText("missed");
  await expect(
    game.locator(".duel .calls-line").first().locator(".vote-tile").last(),
  ).toContainText("B");
  await page.locator("#reset").click();
  await expect(first.first()).toBeVisible();
  await first.nth(1).click();
  await expect(cue).toContainText("Switch to A");
  expect(problems).toEqual([]);
});

test("the compact guide can explain the clue before a phone rotates", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const { problems, game, first, cue, choice } = await practice(page);
  await expect(first.last()).toBeInViewport({ ratio: 0.99 });
  await first.last().click();
  await expect(cue).toContainText("Switch to A");
  await page.getByRole("button", { name: /Explain this step/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Only the reply was lost");
  await checkLabels(page);
  await dialog.getByRole("button", { name: "Back to the game" }).click();
  await page.setViewportSize({ width: 480, height: 320 });
  await expect(game.locator(".call-choice").first()).toBeInViewport({
    ratio: 0.99,
  });
  await choice(0);
  await expect(cue).toContainText("What if?");
  await expect(game.locator(".what-if")).toBeInViewport({ ratio: 0.99 });
  expect(problems).toEqual([]);
});
