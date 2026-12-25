import { expect, test, type Page } from "@playwright/test";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const lens = (p: Page, who: "Host" | "Voter") =>
  p.frameLocator('iframe[title="' + who + ' screen"]');

test("one device runs two synchronized clients and clears its own rehearsal", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() =>
    localStorage.setItem("blackout:v2:display", "flat"),
  );
  await page.goto("./#rehearse");
  await button(page, "Start rehearsal").click();
  const host = lens(page, "Host"),
    voter = lens(page, "Voter");
  const hostButton = host.locator(
    ".lobby-start .primary,.vote-status .primary,.room-next",
  );
  const advance = async () => {
    await expect(hostButton).toBeEnabled();
    await hostButton.press("Enter");
  };
  const tip = async (who: string) => {
    await expect(page.locator(".pair-heading b")).toHaveText(who);
  };
  await expect(host.locator(".lobby-start")).toContainText("1 voter joined");
  const url = page.url();
  expect(new URL(url).hash).toMatch(/^#rehearse\/[A-Z0-9]{6}$/);
  const uninvited = await context.newPage();
  await uninvited.goto(url);
  await expect(uninvited.locator(".call-headline")).toHaveText(
    "Open a rehearsal.",
  );
  await expect(uninvited.locator("iframe")).toHaveCount(0);
  await uninvited.close();
  await advance();
  for (let turn = 0; turn < 3; turn++) {
    await tip("Voter");
    const options = voter.locator("button.call-choice");
    await expect(options.first()).toBeVisible();
    await expect(host.locator(".vote-status button")).toBeDisabled();
    await options.last().press("Enter");
    await tip("Host");
    if (turn === 0) {
      await page.reload();
      await expect(host.locator(".vote-quantity")).toHaveText("1 / 1 voted");
    }
    await expect(
      host.locator(".call-choice.voted,.call-choice.prior"),
    ).toHaveCount(0);
    await advance();
    await expect(host.locator('[data-phase="discuss"]')).toBeVisible();
    await advance();
    await tip("Voter");
    await expect(voter.locator(".call-choice.prior")).toHaveAttribute(
      "data-fix",
      "1",
    );
    await options.first().press("Enter");
    await tip("Host");
    await advance();
    await expect(host.locator(".vote-bars")).toContainText("1 switched");
    await advance();
  }
  await expect(host.locator(".group-log .ledger-row")).toHaveCount(3);
  if (await button(page, "Voter").isVisible())
    await button(page, "Voter").click();
  await expect(voter.locator(".order-ledger .ledger-row")).toHaveCount(3);
  await voter
    .getByRole("button", { name: "End rehearsal", exact: true })
    .click();
  await button(page, "Keep rehearsing").click();
  await button(page, "End rehearsal").click();
  await button(page, "Close and clear rehearsal").click();
  await expect(page).toHaveURL(/#host$/);
  await expect(page.locator(".resume-vote")).toHaveCount(0);
  const code = url.split("/").at(-1)!;
  expect(
    await page.evaluate(
      (c) =>
        ["vote-owner-", "rehearsal-", "ballot-"].some(
          (p) => !!sessionStorage.getItem("blackout:v2:" + p + c),
        ),
      code,
    ),
  ).toBe(false);
  await page.goto("./#vote/" + code);
  await expect(page.locator(".call-headline")).toHaveText("Room unavailable.");
  expect(errors).toEqual([]);
});

test("rehearsing on a phone leaves another host's room available to resume", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./#host");
  await button(page, "Create vote room").click();
  const code = await page.locator(".big-code .vote-code").textContent();
  await button(page, "Blackout, back to menu").click();
  await button(page, "Leave screen only").click();
  await page.goto("./#host");
  const resume = button(page, "Resume room " + code);
  await expect(resume).toBeVisible();
  await page.getByRole("button", { name: /^Rehearse both roles/ }).click();
  const host = lens(page, "Host");
  await expect(host.locator(".lobby-start .primary")).toBeEnabled();
  await host.getByRole("button", { name: "Start voting" }).click();
  await expect(button(page, "Voter")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Host").click();
  await expect(host.locator(".vote-status button")).toBeDisabled();
  await button(page, "Voter").click();
  await lens(page, "Voter").locator(".call-choice").first().click();
  await expect(button(page, "Host")).toHaveAttribute("aria-pressed", "true");
  await button(page, "End rehearsal").click();
  await button(page, "Close and clear rehearsal").click();
  await resume.click();
  await expect(page.locator(".vote-code")).toHaveText(code!);
  await button(page, "Blackout, back to menu").click();
  await button(page, "Close and clear votes").click();
  await expect(page.locator(".call-headline")).toHaveText("Room closed.");
});
