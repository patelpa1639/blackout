import { expect, test, type Page } from "@playwright/test";

const press = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).click();

async function fix(p: Page, node: string) {
  await p.locator("[data-node=" + node + "]").click();
  await p.locator(".repair").click();
  await expect(p.locator(".reading")).toHaveCount(0);
}

test("two levels of offline practice survive a reload and return to the exact original score", async ({
  page,
}) => {
  await page.goto("./#room/unavailable");
  await press(page, "Play solo");
  await fix(page, "cache");
  await fix(page, "workers");
  await fix(page, "payments");
  await expect(page.locator(".score")).toContainText("3 repairs");
  const original = await page.locator(".score").innerText();
  for (const miss of [true, false]) {
    await press(page, "Replay");
    await press(page, "Practice from here");
    await expect(page.locator(".stats")).toContainText("Rewind");
    if (miss) await fix(page, "database");
    await fix(page, "payments");
    await expect(page.locator(".outcome")).toContainText("one fewer repair");
  }
  await page.reload();
  await press(page, "Previous results");
  await expect(page.locator(".stats")).toContainText("Rewind");
  await press(page, "Previous results");
  await expect(page.locator(".stats")).toContainText("Time left");
  expect(await page.locator(".score").innerText()).toBe(original);
});

test("a partial saved game cannot trap the player in an empty city", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "blackout:v2:solo",
      JSON.stringify({
        incident: "checkout",
        phase: "live",
        turns: [],
        discoveries: [],
      }),
    ),
  );
  await page.goto("./#solo");
  await expect(
    page.getByRole("button", { name: "Start incident" }),
  ).toBeVisible();
  expect(new URL(page.url()).hash).toBe("");
  expect(errors).toEqual([]);
});
