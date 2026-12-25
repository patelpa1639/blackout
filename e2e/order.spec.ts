import { test, expect, type Page } from "@playwright/test";

const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
const inspect = (page: Page, name: string) =>
  page
    .getByRole("dialog")
    .getByRole("button", { name: "Inspect " + name, exact: true })
    .click();

test("a player can go from the failed charge to a repair and compare actual messages", async ({
  page,
}) => {
  await page.goto("./#menu");
  await press(page, "Start incident");
  await page.locator(".trace-row").click();
  const check = page.getByRole("region", { name: "Payments check" });
  await expect(check.locator(".exchange code")).toHaveText([
    '{"ticket":"B-417","amount":1299}',
    '{"error":"Missing amountCents"}',
  ]);
  await expect(page.locator(".hops li")).toHaveCount(3);
  await inspect(page, "Payments");
  await expect(page.locator(".repair")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".score")).toContainText("1 repair");
  await press(page, "Proof");
  await expect(page.locator(".hops li")).toHaveCount(4);
  await expect(check).toContainText("Result changed");
  await expect(check.locator(".exchange").first().locator("code")).toHaveText([
    '{"ticket":"B-417","amountCents":1299}',
    '{"charged":1299}',
  ]);
  await check.locator("summary").click();
  await expect(check.locator("details .exchange")).toContainText(
    "Missing amountCents",
  );
  await expect(page.locator(".go-inspect")).toHaveCount(0);
  await page.getByRole("button", { name: /Workers passed 201/ }).click();
  await expect(page.locator(".hop-body")).toContainText("First attempt");
  await expect(page.locator(".hop-body")).toContainText('"queued":true');
  await press(page, "Previous");
  await expect(page.locator(".hops li")).toHaveCount(3);
  await expect(page.locator(".hops")).not.toContainText("queued");
});

test("an HTTP 200 with no stock leads from the failed order to the cache report", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./#puzzle/birch");
  await press(page, "Start challenge");
  await press(page, "Follow order B-417");
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", { name: /Cache failed 200/ }),
  ).toHaveAttribute("aria-expanded", "true");
  await expect(dialog.locator(".hop-body")).toContainText("12,402 items");
  await expect(dialog.locator(".exchange")).toContainText('"available":0');
  await expect(dialog.locator(".hops li")).toHaveCount(2);
  expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0);
  await inspect(page, "Cache");
  await expect(page.locator(".reading")).toContainText("source");
  await page.locator(".repair").click();
  await expect(page.locator(".reading")).toHaveCount(0);
  await page.locator(".trace-row").click();
  await expect(dialog.locator(".hop-body")).toContainText("Same result");
  await expect(dialog.locator(".repeats")).toContainText("2 tests");
});

test("older solo evidence is readable and never invents an exchange", async ({
  page,
}) => {
  await page.goto("./#room/unavailable");
  await press(page, "Play solo");
  await page.locator(".trace-row").waitFor();
  await page.evaluate(() => {
    const key = "blackout:v2:solo";
    const s = JSON.parse(sessionStorage.getItem(key)!);
    for (const turn of s.turns)
      for (const hop of turn.report.hops) delete hop.exchange;
    sessionStorage.setItem(key, JSON.stringify(s));
  });
  await page.reload();
  await page.locator(".trace-row").click();
  await expect(page.getByRole("dialog")).toContainText(
    "Payment format changed",
  );
  await expect(page.locator(".exchange")).toHaveCount(0);
  await inspect(page, "Payments");
  await page.locator(".repair").click();
  await press(page, "Trace");
  await page.locator(".hop-body summary").click();
  await expect(page.locator(".hop-body details")).toContainText(
    "no saved message body",
  );
  await expect(page.locator(".exchange")).toHaveCount(1);
});
