import { test, expect } from "@playwright/test";
import { echoPace } from "../game/recording";
import { raceTime } from "../web/format";

test("a hidden case shows a recorded pace without revealing the AI's route until the result", async ({
  page,
}) => {
  const press = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  // North has two genuine AI mistakes, including the premature cache refresh.
  await page.goto("./#puzzle/north");
  await press("Share link");
  await expect(page.locator(".echo-pace time")).toHaveText(
    raceTime(echoPace("north")),
  );
  await page.locator(".echo-pace summary").click();
  await expect(page.locator(".echo-pace p")).toContainText(
    "20-second head start",
  );
  await expect(page.locator(".standings")).toHaveCount(0);
  await press("Close dialog");
  await press("Start challenge");
  await expect(page.locator(".pin.unknown")).toHaveCount(5);
  await expect(page.locator(".rival-result, .comparisons")).toHaveCount(0);
  for (const district of ["database", "cache", "workers"]) {
    await page.locator("[data-node=" + district + "]").click();
    await page.locator(".repair").click();
    await expect(page.locator(".reading")).toHaveCount(0);
  }
  await expect(page.locator(".rival-result")).toContainText("Beat Echo");
  await page.locator(".rival-result").click();
  const recording = page.locator(".comparisons .route-steps").last();
  await expect(recording).toContainText("Echo");
  await expect(recording.locator("li")).toHaveCount(11);
  await expect(recording.locator(".down")).toHaveCount(2);
  await expect(recording.getByRole("link")).toHaveCount(11);
  await expect(recording).toContainText("The source still showed zero.");
  await expect(recording).toContainText("The store entrance was already open.");
  await expect(
    page.locator(".comparisons .route-steps").first().getByRole("link"),
  ).toHaveCount(0);
  await expect(recording.locator("li").nth(1)).toContainText("Refresh cache");
  await expect(page.locator("dialog")).toContainText("Mastra recorded");
  await press("Done");
  await page.reload();
  await expect(page.locator(".rival-result")).toContainText("Beat Echo");
  await press("Replay");
  await press("Practice from here");
  await expect(page.locator(".stats")).toContainText("Rewind");
  await expect(page.locator(".race-bar,.rival-result")).toHaveCount(0);
});
