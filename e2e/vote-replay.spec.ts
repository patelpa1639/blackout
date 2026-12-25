import { test, expect, type Page } from "@playwright/test";
import { calls, turns, type Choice } from "../game/calls";
import { recordedVotes, replayStats } from "../game/voteReplay";
import { testBoth } from "../lab/calls";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const choose = (p: Page, n: Choice) =>
  p.locator("button.call-choice").nth(n).click();
const opener = (p: Page) =>
  p.getByRole("button", { name: /64 scripted voters Replay votes/i });

test("only a scored choice unlocks the matching room replay and your picks stay separate", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./#try/beacon");
  const saved = () =>
    page.evaluate(() => sessionStorage.getItem("blackout:v2:calls"));
  for (const seed of [0, 7]) {
    for (const turn of turns) {
      const { success, results } = await testBoth(seed, turn);
      const totals = recordedVotes(turn, success);
      const stats = replayStats(totals, turn, success);
      await expect(opener(page)).toHaveCount(0);
      await choose(page, success === 0 ? 1 : 0);
      await expect(page.locator(".call-clue")).toBeVisible();
      await expect(opener(page)).toHaveCount(0);
      await choose(page, success);
      await expect(opener(page)).toBeVisible();
      const before = await saved();
      await opener(page).click();
      const d = page.getByRole("dialog");
      await expect(d).toContainText(
        calls[turn].place + " · 64 scripted voters",
      );
      await expect(d.locator("#modal-title")).toHaveText(
        stats.changed + " switched.",
      );
      await expect(d.locator(".vote-match")).toContainText(
        "You matched " + stats.improved + " scripted voters.",
      );
      for (const n of [0, 1]) {
        const column = d.locator(".vote-sides>div").nth(n);
        await expect(column).toContainText(results[n].title);
        await expect(column.locator("strong")).toHaveText(
          "First " + stats.first[n] + " Final " + stats.final[n],
        );
      }
      const bar = d.getByRole("slider");
      await expect(bar).toHaveValue("1000");
      await button(page, "First").click();
      await expect(bar).toHaveValue("0");
      await bar.press("PageUp");
      await expect
        .poll(async () => Number(await bar.inputValue()))
        .toBeGreaterThan(0);
      await button(page, "Final").click();
      await expect(bar).toHaveValue("1000");
      await d.locator("summary").click();
      await expect(d).toContainText("local Convex test");
      if (!turn && !seed) {
        await expect(d).toContainText("21 fewer double charges.");
        await expect(d).toContainText("$272.79 less");
      } else await expect(d).not.toContainText("in duplicate payments");
      await button(page, "Back to your order").click();
      await expect(d).toHaveCount(0);
      expect(await saved()).toBe(before);
      await page.locator(".reveal-actions .primary").click();
    }
    await expect(page.locator(".final-pair>div").first()).toContainText(
      seed === 0 ? "3/3" : "6/6",
    );
    if (seed === 0) await button(page, "Play the flip side").click();
  }
  expect(errors).toEqual([]);
});

test("a motion replay runs once and can be paused or scrubbed without sending any requests", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("./#call");
  await choose(page, 1);
  await expect(page.locator(".call-clue")).toBeVisible();
  await choose(page, 0);
  await expect(opener(page)).toBeVisible();
  const pending: string[] = [];
  await context.setOffline(true);
  page.on("request", (r) => {
    if (!/\.(?:webp|woff2)$/.test(r.url())) pending.push(r.url());
  });
  await opener(page).click();
  const bar = page.getByRole("slider");
  await expect
    .poll(async () => Number(await bar.inputValue()))
    .toBeGreaterThan(24);
  await button(page, "Pause").click();
  const t = await bar.inputValue();
  await expect(button(page, "Resume")).toBeVisible();
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  expect(await bar.inputValue()).toBe(t);
  await button(page, "Resume").click();
  await expect(bar).toHaveValue("1000", { timeout: 11000 });
  await button(page, "Replay").click();
  await button(page, "First").click();
  await expect(bar).toHaveValue("0");
  await expect(button(page, "Play")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(pending).toEqual([]);
});
