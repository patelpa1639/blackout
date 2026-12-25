import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

async function audit(page: Page, state: string) {
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect
    .soft(
      violations.map((rule) => ({
        rule: rule.id,
        nodes: rule.nodes.map((n) => n.target),
        message: rule.nodes[0]?.failureSummary,
      })),
      state,
    )
    .toEqual([]);
}
for (const viewport of [
  { width: 1366, height: 820 },
  { width: 390, height: 844 },
]) {
  test(
    "accessibility across the full drill at " + viewport.width + "px",
    async ({ page }) => {
      test.setTimeout(90000);
      await page.setViewportSize(viewport);
      const press = async (name: string | RegExp) =>
        page
          .getByRole("button", { name, exact: typeof name === "string" })
          .click();
      const dismiss = async () => press("Close dialog");
      const modal = async (name: string | RegExp) => {
        await press(name);
        await expect(page.getByRole("dialog")).toBeVisible();
        await audit(page, String(name));
        await dismiss();
      };
      await page.goto("./");
      await expect(page.locator(".opening")).toBeVisible();
      await audit(page, "First decision");
      await press("All modes");
      await expect(page.locator(".landing")).toBeVisible();
      await audit(page, "Menu");
      await modal("Settings");
      await modal("Choose incident");
      await modal("How to play");
      await press("Play together");
      await audit(page, "Crew picker");
      await page.locator(".mission-row").first().click();
      await expect(page.locator(".assembly")).toBeVisible();
      await audit(page, "Ready room");
      await press("Blackout, back to menu");
      await press("Leave room");
      await press("Race Echo");
      await audit(page, "Race or play a recorded mistake");
      await page.locator(".mission-row").nth(1).click();
      await expect(page.locator(".first-look")).toBeVisible();
      await audit(page, "Live incident");
      await modal(/^Invite /);
      await modal("Voice");
      await modal("All services");
      await page.locator(".race-bar").click();
      await audit(page, "Activity log");
      await dismiss();
      await page.locator(".trace-row").click();
      await audit(page, "Order trace");
      await dismiss();
      await page.locator("[data-node=cache]").click();
      await audit(page, "Inspection");
      await page.locator(".repair").click();
      await expect(page.locator(".win")).toBeVisible();
      await audit(page, "Success");
      await press("Incident report");
      await page.locator(".test-log summary").click();
      await audit(page, "Cause and decision log");
      await press("Scorecard");
      await expect(page.locator(".scorecard img")).toBeVisible();
      await audit(page, "Scorecard");
      await dismiss();
      await page.locator(".rival-result").click();
      await expect(page.locator(".comparisons")).toContainText("Your crew");
      await expect(page.locator("dialog")).toContainText("Mastra recorded");
      await audit(page, "Recorded rival");
      await dismiss();
      await press("Replay");
      await audit(page, "Replay");
      await modal("Share replay");
      await press("Practice from here");
      await expect(page.locator(".brief")).toContainText("Rewound");
      await page.locator("[data-node=cache]").click();
      await page.locator(".repair").click();
      await press("Compare repairs");
      await audit(page, "Compare repairs");
    },
  );
}

test("outage designer, hidden services and live scoreboard", async ({
  page,
}) => {
  await page.goto("./#menu");
  await page.getByRole("button", { name: "Break the city" }).click();
  await page.locator("[data-switch=gateway]").click();
  await audit(page, "Editor");
  await page.getByRole("button", { name: "Create challenge" }).click();
  await expect(page.locator(".standings")).toBeVisible();
  await audit(page, "Empty scoreboard");
  const screen = await page.context().newPage();
  await screen.goto((await page.locator(".wall-link").getAttribute("href"))!);
  await expect(screen.locator(".wall-hero")).toBeVisible();
  await audit(screen, "Empty race board");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await audit(page, "Challenge landing");
  await page.getByRole("button", { name: "Start challenge" }).click();
  await expect(page.locator(".pin.unknown")).toHaveCount(5);
  await audit(page, "Hidden city");
  await expect(screen.locator(".lane-progress")).toBeVisible();
  await audit(screen, "Live race board");
  await page.locator("[data-node=gateway]").click();
  await page.locator(".repair").click();
  // The live standings shortcut closes as soon as the delivery arrives.
  await expect(page.locator(".win")).toBeVisible();
  await page.getByRole("button", { name: "Standings", exact: true }).click();
  await expect(page.locator(".standings li")).toContainText("Crew 1");
  await audit(page, "Final standings");
  await expect(screen.locator(".race-wins li")).toBeVisible();
  await audit(screen, "Completed race board");
  await screen.close();
});

test("daily standings and the timed crew setup", async ({ page }) => {
  await page.goto("./#daily");
  await expect(page.locator(".intro .eyebrow")).toContainText("Daily outage");
  await audit(page, "Daily outage");
  await page.getByRole("button", { name: "Standings", exact: true }).click();
  await expect(page.locator(".standings")).toBeVisible();
  await page.locator(".echo-pace summary").click();
  await expect(page.locator(".echo-pace p")).toBeVisible();
  await audit(page, "Daily standings");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Play together" }).click();
  await expect(page.locator(".assembly")).toBeVisible();
  await audit(page, "Daily ready room");
});

test("read-only links, live inspection and the spectator log", async ({
  page,
  context,
}) => {
  const press = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("./#menu");
  await press("Play together");
  await page.locator(".mission-row").nth(4).click();
  await press("Watch only");
  const watch = page.getByRole("link", { name: "Watch in a new tab" });
  await expect(watch).toBeVisible();
  await audit(page, "Watch invitation");
  const [viewer] = await Promise.all([
    context.waitForEvent("page"),
    watch.click(),
  ]);
  await viewer.setViewportSize({ width: 390, height: 844 });
  await expect(viewer.locator(".spectate")).toBeVisible();
  await audit(viewer, "Spectator in the ready room");
  await press("Start together");
  await page.locator("[data-node=database]").click();
  await expect(viewer.locator(".following")).toContainText("Kite");
  await audit(viewer, "Live spectator");
  await viewer.locator(".spectator").click();
  await expect(viewer.locator("dialog .event-list")).toBeVisible();
  await audit(viewer, "Crew activity");
});

test("crew messages can be read on the map and in the activity log", async ({
  page,
  context,
}) => {
  await page.goto("./#menu");
  await page.getByRole("button", { name: "Start incident" }).click();
  await expect(page.locator(".first-look")).toBeVisible();
  const peer = await context.newPage();
  await peer.goto(page.url());
  await peer.locator("[data-node=payments]").click();
  await peer.getByRole("button", { name: "On it", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("[data-node=database]").click();
  await page.getByRole("button", { name: "Hold", exact: true }).click();
  await expect(page.locator(".quick-signals .call-hold")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".crew-calls")).toContainText("Handling Payments");
  await audit(page, "Teammates signaling a repair");
  await page.locator(".history").click();
  await expect(page.locator("dialog .crew-calls button")).toHaveCount(2);
  await audit(page, "All active crew signals");
});

test("the interactive guide and a service report support keyboard and screen reader navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./#demo");
  await expect(page.locator(".lesson-note")).toBeVisible();
  await audit(page, "Guided overview");
  const chooser = page.getByRole("button", { name: /Choose recording/ });
  await chooser.press("Enter");
  await expect(page.getByRole("dialog")).toContainText("Recorded runs");
  await audit(page, "Recorded incidents");
  await page.getByRole("button", { name: /Outages ·/ }).press("Enter");
  await expect(page.locator(".recorded-runs button")).toHaveCount(23);
  await audit(page, "Recorded outages");
  await page.keyboard.press("Escape");
  await expect(chooser).toBeFocused();
  await page
    .getByRole("button", { name: "Play together", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Take over together");
  await audit(page, "Shared guide practice");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Share this step" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await audit(page, "Share this guided step");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.locator("[data-node=cache]").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await audit(page, "Service snapshot");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("slider").press("End");
  await expect(page.locator(".pin.ok")).toHaveCount(5);
  await audit(page, "Lesson completion");
  await page
    .getByRole("button", { name: "Recorded Echo", exact: true })
    .click();
  await page.locator(".echo-reports summary").press("Enter");
  await page.locator(".echo-json summary").press("Enter");
  await expect(page.locator(".echo-json pre")).toBeVisible();
  await audit(page, "Recording inputs and decision controls");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Recorded Echo", exact: true }),
  ).toBeFocused();
});

test("a keyboard user can organize a group, project its start and race", async ({
  page,
  context,
}) => {
  const key = async (name: string) =>
    page.getByRole("button", { name, exact: true }).press("Enter");
  await page.goto("./#menu");
  await key("Break the city");
  await page.locator("[data-switch=gateway]").press("Enter");
  await page
    .getByRole("checkbox", { name: /Start crews together/ })
    .press("Space");
  await audit(page, "Group start option");
  await key("Create group race");
  await expect(page.locator(".group-start")).toContainText("0/8 crews");
  await audit(page, "Organizer instructions");
  const publicBoard = await context.newPage();
  await publicBoard.goto(
    (await page.locator(".wall-link").getAttribute("href"))!,
  );
  await expect(publicBoard.locator(".crew-slots li")).toHaveCount(8);
  await page.keyboard.press("Escape");
  await key("Enter race");
  await expect(page.locator(".assembly")).toContainText("Crew 1");
  await audit(page, "Organizer in a ready room");
  await expect(publicBoard.locator(".crew-slots .entered")).toHaveCount(1);
  await audit(publicBoard, "Race waiting for crews");
  await key("Start 5s countdown");
  await expect(publicBoard.locator(".group-clock.counting")).toBeVisible();
  await audit(publicBoard, "Projector countdown");
  await expect(page.locator(".pin.unknown")).toHaveCount(5, { timeout: 12000 });
  await page.locator("[data-node=gateway]").press("Enter");
  await page.locator(".repair").press("Enter");
  await expect(publicBoard.locator(".race-wins li")).toHaveCount(1);
});

test("Make the call supports keyboard play through the order and its two receipts", async ({
  page,
}) => {
  test.setTimeout(65000);
  await page.goto("./#call");
  await expect(page.locator(".call-headline")).toBeFocused();
  await audit(page, "Initial call");
  await page.keyboard.press("b");
  await expect(page.locator(".call-clue")).toBeVisible();
  await audit(page, "Same controls with new evidence");
  await page.keyboard.press("a");
  await expect(page.locator(".call-reveal h1")).toBeFocused();
  await audit(page, "Receipt comparison");
  const replayVote = page.getByRole("button", {
    name: /64 scripted voters Replay votes/i,
  });
  await replayVote.press("Enter");
  await page.locator(".vote-notes > summary").press("Enter");
  await audit(page, "Switches in a scripted room");
  await page.keyboard.press("Escape");
  await expect(replayVote).toBeFocused();
  const whatIf = page.getByRole("button", { name: "What if?" });
  await whatIf.press("Enter");
  await expect(page.locator(".experiment-case")).toHaveCount(2);
  await audit(page, "Test the same fix against a changed clue");
  await page.locator(".repeat-test").press("Enter");
  await page.locator(".experiment-wire > summary").press("Enter");
  await audit(page, "Repeat a payment ID and inspect both outcomes");
  await page.keyboard.press("Escape");
  await expect(whatIf).toBeFocused();
  await page.getByRole("button", { name: "Inspect tests" }).press("Enter");
  await page.locator(".test-event summary").press("Enter");
  await audit(page, "Sentry evidence");
  await page.getByRole("button", { name: "Echo", exact: true }).press("Enter");
  await page.locator(".test-utterance summary").last().press("Enter");
  await audit(page, "Echo recording");
  await page.keyboard.press("Escape");
  await page.locator(".reveal-actions .primary").press("Enter");
  await page.setViewportSize({ width: 390, height: 844 });
  for (const stop of [1, 2]) {
    await expect(page.locator(".call-stage")).toHaveAttribute(
      "data-stop",
      String(stop),
    );
    await page.keyboard.press("1");
    await expect(page.locator(".call-clue")).toBeVisible();
    await page.keyboard.press("a");
    await expect(page.locator(".call-reveal h1")).toBeFocused();
    if (stop === 1) await audit(page, "Missed market repair");
    await page.keyboard.press("Enter");
  }
  await expect(page.locator(".call-score h1")).toBeFocused();
  await audit(page, "Order report");
  await page.locator(".watch-delivery").press("Enter");
  await expect(page.locator(".delivery-play")).toBeFocused();
  await audit(page, "Paused delivery replay");
  await page.keyboard.press("End");
  await expect(page.locator(".delivery-figure")).toHaveText("B-417");
  await audit(page, "Shipped order in the replay");
  await page.keyboard.press("Escape");
  await expect(page.locator(".watch-delivery")).toBeFocused();
  await page.locator(".ledger-row").first().press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".ledger-row").first()).toBeFocused();
  await page.getByRole("button", { name: "Play the flip side" }).press("Enter");
  for (const key of ["b", "a", "a"]) {
    await expect(page.locator(".call-stage")).toHaveAttribute(
      "data-phase",
      "first",
    );
    await page.keyboard.press("b");
    await expect(page.locator(".call-clue")).toBeVisible();
    await page.keyboard.press(key);
    await expect(page.locator(".call-reveal h1")).toBeFocused();
    await page.keyboard.press("Enter");
  }
  const compare = page.getByRole("button", { name: "Compare orders" });
  await compare.press("Enter");
  await expect(page.locator(".comparison table")).toBeVisible();
  await audit(page, "Compare the two completed orders");
  await page
    .getByRole("button", { name: "Market", exact: true })
    .press("Enter");
  await expect(
    page.getByRole("region", { name: "Clues and working fixes" }),
  ).toContainText("Both shelves");
  await audit(page, "Compare market clues");
  await page.keyboard.press("Escape");
  await expect(compare).toBeFocused();
});

test("host and voter can run the room without a pointer or announcement of other picks", async ({
  page: host,
  context,
}) => {
  test.setTimeout(110000);
  const voter = await context.newPage();
  await voter.setViewportSize({ width: 390, height: 844 });
  const press = (p: Page, name: string) =>
    p.getByRole("button", { name, exact: true }).press("Enter");
  await host.goto("./#host");
  await expect(host.locator(".vote-pace")).toBeVisible();
  await audit(host, "Vote pace");
  await press(host, "60 sec");
  await press(host, "Create vote room");
  await expect(host.locator(".vote-code")).toBeVisible();
  await audit(host, "Projector lobby");
  await host.locator("button.vote-room-code").press("Enter");
  await expect(host.getByRole("dialog")).toBeVisible();
  await audit(host, "Share room");
  await host.keyboard.press("Escape");
  await expect(host.locator("button.vote-room-code")).toBeFocused();
  await voter.goto("./#join");
  await expect(voter.getByRole("textbox")).toBeVisible();
  await audit(voter, "Code form");
  await voter
    .getByRole("textbox")
    .fill((await host.locator(".vote-code").textContent())!);
  await voter.getByRole("textbox").press("Enter");
  await expect(voter.locator(".vote-wait")).toBeVisible();
  await audit(voter, "Waiting voter");
  await expect(host.locator(".lobby-start .primary")).toBeEnabled();
  await press(host, "Start voting");
  for (const stop of [0, 1, 2]) {
    await expect(voter.locator(".call-stage")).toHaveAttribute(
      "data-phase",
      "first",
    );
    await expect(voter.locator(".call-headline")).toBeFocused();
    if (!stop) await audit(host, "First vote");
    await voter.keyboard.press("a");
    await expect(voter.locator(".call-choice.voted")).toBeVisible();
    if (!stop) await audit(voter, "Locked first vote");
    await press(host, "Show clue");
    await expect(voter.locator(".call-clue")).toBeVisible();
    if (!stop) await audit(voter, "Clue and new vote");
    await voter.keyboard.press("b");
    await expect(voter.locator(".call-choice.voted")).toBeVisible();
    await press(host, "Test both fixes");
    await expect(host.locator(".vote-bars")).toBeVisible();
    if (!stop) {
      await audit(host, "Vote split");
      await audit(voter, "Private result");
    }
    await host.locator(".room-next").press("Enter");
  }
  await expect(host.locator(".group-log")).toBeVisible();
  await audit(host, "Group score");
  await press(host, "Room results");
  await expect(host.locator(".slip-art img")).toBeVisible();
  await audit(host, "Public scorecard");
  await press(host, "Debrief");
  await audit(host, "Facilitator debrief");
  await press(host, "Verify");
  await press(host, "Rerun 6 tests");
  await expect(host.locator(".rerun-result")).toContainText(
    "All 6 outcomes match",
  );
  await host.locator(".verify-order summary").click();
  await audit(host, "Order verification");
  await host.keyboard.press("Escape");
  await expect(
    host.getByRole("button", { name: "Room results" }),
  ).toBeFocused();
  await host.locator(".ledger-row").first().press("Enter");
  await expect(host.getByRole("dialog")).toBeVisible();
  await audit(host, "Review paired votes");
  await host.keyboard.press("Escape");
  await press(host, "Close this room");
  await audit(host, "Close confirmation");
  await press(host, "Close and clear votes");
  await expect(voter.locator(".call-headline")).toHaveText("Room closed.");
  await audit(voter, "Ended room");
});

test("both rehearsal screens have keyboard controls and readable labels", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("blackout:v2:display", "flat"),
  );
  await page.goto("./#rehearse");
  await page.getByRole("button", { name: "Start rehearsal" }).press("Enter");
  const h = page.frameLocator('[title="Host screen"]'),
    v = page.frameLocator('[title="Voter screen"]');
  const start = h.getByRole("button", { name: "Start voting" });
  await expect(start).toBeEnabled();
  await audit(page, "Rehearsal lobby");
  await start.press("Enter");
  await expect(v.locator("button.call-choice").first()).toBeEnabled();
  await audit(page, "Rehearsal vote");
  await v.locator("button.call-choice").first().press("Enter");
  await expect(h.locator(".vote-status button")).toBeEnabled();
  await page.setViewportSize({ width: 390, height: 844 });
  await audit(page, "Rehearsal phone");
  await page
    .getByRole("button", { name: "End rehearsal", exact: true })
    .press("Enter");
  await page
    .getByRole("button", { name: "Close and clear rehearsal" })
    .press("Enter");
  await expect(page).toHaveURL(/#host$/);
});

test("the film has a readable transcript and keyboard choices", async ({
  page,
}) => {
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 820 });
    await page.goto("./#film");
    await expect(page.locator(".cinema-hit")).toBeVisible();
    await audit(page, "Video cover");
    await page.locator(".cinema-more summary").press("Enter");
    await audit(page, "Question transcript");
    await page.locator(".cinema-switch").press("Enter");
    await page.locator(".cinema-more summary").press("Enter");
    await audit(page, "Demo and transcript");
  }
});
