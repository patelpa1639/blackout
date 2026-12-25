import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { isCode } from "../game/audience";
import { calls, turns, type Choice } from "../game/calls";
import { testBoth } from "../lab/calls";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const phase = (p: Page, n: string) =>
  expect(p.locator(".call-stage")).toHaveAttribute("data-phase", n);
const cast = async (p: Page, n: Choice) => {
  await p.keyboard.press(n === 0 ? "a" : "b");
  await expect(p.locator(".call-choice.voted")).toHaveAttribute(
    "data-fix",
    String(n),
  );
  await expect(p.locator(".vote-meter")).toContainText("Vote locked");
};
const next = (host: Page) =>
  host
    .locator(".lobby-start .primary,.vote-status .primary,.room-next")
    .press("Enter");
async function create(host: Page) {
  await button(host, "60 sec").click();
  await button(host, "Create vote room").click();
  await expect(host.locator(".big-code")).toBeVisible();
  const code = (await host.locator(".vote-code").textContent())!;
  expect(isCode(code)).toBe(true);
  const invite = (await host.locator(".voting-invite a").getAttribute("href"))!;
  expect(new URL(invite).hash).toBe("#vote/" + code);
  expect(new URL(invite).search).toBe("");
  expect(new URL(host.url()).hash).toBe("#host/" + code);
  await expect(button(host, "Start voting")).toBeDisabled();
  return { code, invite };
}
async function end(p: Page) {
  await button(p, "Blackout, back to menu").click();
  await button(p, "Close and clear votes").click();
  await expect(p.locator(".call-headline")).toHaveText("Room closed.");
}

test("the projector withholds choices, reveals a shared test and gives each voter a private score", async ({
  page: host,
  context,
}) => {
  test.setTimeout(85000);
  const alice = await context.newPage();
  const bob = await context.newPage();
  const all = [host, alice, bob];
  const errors: string[] = [];
  for (const p of all) {
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(() =>
      localStorage.setItem("blackout:v2:display", "flat"),
    );
  }
  await host.goto("./?ref=private#menu");
  await button(host, "Play together").click();
  await button(host, "Host a vote").click();
  const { code, invite } = await create(host);
  await alice.goto("./#join");
  await alice.getByRole("textbox").fill("123");
  await button(alice, "Join vote").click();
  await expect(alice.getByRole("alert")).toContainText("six characters");
  await alice
    .getByRole("textbox")
    .fill((code.slice(0, 3) + " " + code.slice(3)).toLowerCase());
  await alice.getByRole("textbox").press("Enter");
  await expect(alice.locator(".vote-wait")).toBeVisible();
  await bob.goto(host.url());
  await expect(bob.locator(".call-headline")).toHaveText("Voting screen.");
  await expect(button(bob, "Start voting")).toHaveCount(0);
  await button(bob, "Join this vote").click();
  await expect(bob.locator(".vote-wait")).toBeVisible();
  expect(bob.url()).toBe(invite);
  await expect(host.locator(".lobby-start")).toContainText("2 voters joined");
  await next(host);
  for (const i of turns) {
    for (const p of all) {
      await phase(p, "first");
      await expect(p.locator(".call-headline")).toHaveText(calls[i].title);
      await expect(p.locator(".vote-bar,.call-clue,.call-ticket")).toHaveCount(
        0,
      );
    }
    await cast(alice, 1);
    await expect(host.locator(".vote-meter")).toContainText("1 / 2 voted");
    await expect(host.locator(".vote-lights i")).toHaveCount(2);
    await expect(host.locator(".vote-lights i.voted")).toHaveCount(1);
    await expect(
      host.locator(".call-choice.voted,button.call-choice,.vote-bar"),
    ).toHaveCount(0);
    await expect(bob.locator(".call-choice.voted")).toHaveCount(0);
    await cast(bob, 0);
    await expect(host.locator(".vote-lights i.voted")).toHaveCount(2);
    if (i === 0) {
      await alice.reload();
      await expect(alice.locator(".call-choice.voted")).toHaveAttribute(
        "data-fix",
        "1",
      );
      await host.reload();
      await expect(button(host, "Show clue")).toBeVisible();
    }
    await expect(host.locator(".vote-meter")).toContainText("2 / 2 voted");
    await next(host);
    for (const p of all) {
      await phase(p, "final");
      await expect(p.locator(".vote-bar,.call-ticket")).toHaveCount(0);
      await expect(p.locator(".call-clue")).toBeVisible();
    }
    const possibilities = await Promise.all([testBoth(0, i), testBoth(7, i)]);
    const clue = await host.locator(".call-clue p").innerText();
    const check = possibilities.find((r) => r.clue.detail === clue);
    if (!check) throw Error("Not a recognized clue");
    await cast(alice, check.success);
    await cast(bob, check.success === 0 ? 1 : 0);
    await expect(host.locator(".vote-meter")).toContainText("2 / 2 voted");
    await next(host);
    for (const p of all) {
      await phase(p, "reveal");
      const bars = p.locator(".vote-bar");
      await expect(bars).toHaveCount(2);
      for (const bar of await bars.all())
        await expect(bar).toHaveAttribute(
          "aria-label",
          /A received 1. B received 1/,
        );
      await expect(p.locator(".call-ticket.safe")).toContainText(
        check.results[check.success].title,
      );
      await expect(p.locator(".call-ticket.failed")).toContainText(
        check.results[check.success === 0 ? 1 : 0].value,
      );
    }
    await expect(host.locator(".call-headline")).toHaveText("1 of 2 right.");
    await expect(alice.locator(".call-ticket.safe")).toContainText("Your call");
    await expect(bob.locator(".call-ticket.failed")).toContainText("Your call");
    if (i === 0) {
      const ids = await Promise.all(
        all.map(async (p) => {
          await button(p, "Inspect tests").click();
          await expect(p.getByRole("dialog")).toContainText("Convex ran");
          const event = await p
            .locator(".test-event code")
            .first()
            .textContent();
          await button(p, "Close dialog").click();
          return event;
        }),
      );
      expect(ids[0]).toMatch(/^Event .+/);
      expect(new Set(ids).size).toBe(1);
    }
    await next(host);
  }
  for (const p of all) await phase(p, "complete");
  await expect(host.locator(".group-log .ledger-row")).toHaveCount(3);
  await expect(host.locator(".final-pair>div").first()).toContainText("0/3");
  await expect(alice.locator(".final-pair>div").first()).toContainText("3/3");
  await expect(bob.locator(".final-pair>div").first()).toContainText("0/3");
  for (const person of [host, alice]) {
    const group = person === host;
    await button(person, group ? "Room results" : "Save results").click();
    await expect(person.locator(".slip-art img")).toHaveAttribute(
      "alt",
      group ? /Room 0 of 3/ : /Player 3 of 3/,
    );
    await button(person, "Debrief").click();
    const pending = person.waitForEvent("download");
    await person.getByRole("link", { name: "Save debrief" }).click();
    const text = await readFile((await (await pending).path())!, "utf8");
    expect(text).toContain(
      group ? "Room scored 0 of 3" : "Player scored 3 of 3",
    );
    expect(text.includes("Your calls")).toBe(!group);
    expect(text.includes("Voters in both rounds")).toBe(group);
    expect(text).toContain("#try/");
    expect(text).not.toContain(code);
    expect(text).not.toMatch(/#(?:host|vote)\//);
    await button(person, "Verify").click();
    const save = person.waitForEvent("download");
    await person.getByRole("link", { name: "Save test data" }).click();
    const raw = await readFile((await (await save).path())!, "utf8");
    expect(raw).not.toContain(code);
    expect(raw).not.toMatch(
      /"(?:room|voter|keyToken|totals|ballots)"|#(?:host|vote)\//,
    );
    const proof = JSON.parse(raw);
    expect(proof.stops).toHaveLength(3);
    expect(text).toContain("npm run reproduce -- order " + proof.sailing);
    const fetch = person.waitForRequest("**/order/" + proof.sailing);
    await button(person, "Rerun 6 tests").click();
    const req = await fetch;
    expect(req.method()).toBe("GET");
    expect(req.postData()).toBeNull();
    const sent = await req.allHeaders();
    for (const name of ["authorization", "cookie", "referer"])
      expect(sent[name]).toBeUndefined();
    await expect(person.locator(".rerun-result")).toContainText(
      "All 6 outcomes match",
    );
    await expect(person.locator(".rerun-result")).toContainText("Convex");
    await button(person, "Close dialog").click();
  }
  await host.locator(".ledger-row").first().click();
  await expect(host.getByRole("dialog").locator(".vote-bar")).toHaveCount(2);
  await host.keyboard.press("Escape");
  await end(host);
  for (const p of [alice, bob])
    await expect(p.locator(".call-headline")).toHaveText("Room closed.");
  expect(errors).toEqual([]);
});

test("a host can return to the same tab and a late voter can cast only the final ballot", async ({
  page: host,
  context,
}) => {
  await host.goto("./#call");
  await button(host, "Host a vote").click();
  const { invite, code } = await create(host);
  const newTab = context.waitForEvent("page");
  await host.getByRole("link", { name: "Open voting tab" }).click();
  const first = await newTab;
  await expect(first.locator(".vote-wait")).toBeVisible();
  expect(await first.evaluate(() => window.opener === null)).toBe(true);
  await button(host, "Blackout, back to menu").click();
  await button(host, "Leave screen only").click();
  await button(host, "Play together").click();
  await button(host, "Host a vote").click();
  await button(host, "Resume room " + code).click();
  await expect(host.locator(".lobby-start")).toContainText("1 voter joined");
  await next(host);
  await phase(first, "first");
  await cast(first, 0);
  await next(host);
  await phase(first, "final");
  const late = await context.newPage();
  await late.goto(invite);
  await phase(late, "final");
  await expect(late.locator(".call-clue")).toBeVisible();
  await expect(late.locator(".call-choice.prior")).toHaveCount(0);
  await cast(late, 1);
  await next(host);
  await phase(late, "reveal");
  await expect(late.locator(".vote-bars")).toContainText("No paired votes");
  await button(late, "Replay votes").click();
  const partial = late.getByRole("dialog");
  await expect(partial).toContainText(
    "1 voted only at first. 1 voted only at the end.",
  );
  await expect(partial.locator(".vote-match")).toHaveCount(0);
  await expect(partial).not.toContainText("scripted");
  await expect(partial).not.toContainText("in duplicate payments");
  await button(late, "Back to the room").click();
  await expect(late.locator(".calls-line").first()).toContainText("Final");
  await expect(first.locator(".calls-line").first()).toContainText("Missed");
  await end(host);
  await expect(first.locator(".call-headline")).toHaveText("Room closed.");
  await button(host, "Back to menu").click();
  await button(host, "Play together").click();
  await button(host, "Host a vote").click();
  await expect(host.locator(".vote-pace")).toBeVisible();
  await expect(button(host, "Resume room " + code)).toHaveCount(0);
  await late.reload();
  await expect(late.locator(".call-headline")).toHaveText("Room unavailable.");
  await button(late, "Enter another code").click();
  await expect(late.getByRole("textbox")).toBeVisible();
});

test("connection loss freezes input without forking a local vote", async ({
  page: host,
  browser,
}) => {
  await host.goto("./#host");
  const { invite } = await create(host);
  const guest = await browser.newPage({
    viewport: { width: 360, height: 640 },
    reducedMotion: "reduce",
  });
  try {
    await guest.goto(invite);
    await expect(guest.locator(".vote-wait")).toBeVisible();
    await next(host);
    await phase(guest, "first");
    await guest.context().setOffline(true);
    await expect(guest.locator(".vote-notice")).toContainText("Reconnecting");
    await expect(guest.locator("button.call-choice").first()).toBeDisabled();
    await guest.keyboard.press("a");
    await expect(host.locator(".vote-meter")).toContainText("0 / 1 voted");
    await next(host);
    await phase(host, "final");
    await guest.context().setOffline(false);
    await phase(guest, "final");
    await expect(guest.locator(".vote-notice")).toHaveCount(0);
    await expect(guest.locator(".call-choice.prior")).toHaveCount(0);
    await cast(guest, 0);
    await next(host);
    await phase(guest, "reveal");
    await expect(host.locator(".vote-bar").first()).toHaveAttribute(
      "aria-label",
      /A received 0. B received 0/,
    );
    await end(host);
  } finally {
    await guest.close();
  }
});

test("Discuss keeps ballots sealed until the host opens the second vote", async ({
  page: host,
  context,
}) => {
  const visitor = await context.newPage();
  await host.goto("./#host");
  await button(host, "Discuss").click();
  await expect(host.locator(".vote-note")).toContainText("No timer");
  await button(host, "Create vote room").click();
  await expect(host.locator(".big-code")).toBeVisible();
  const invite = (await host.locator(".voting-invite a").getAttribute("href"))!;
  await visitor.goto(invite);
  await expect(visitor.locator(".voter-steps")).toContainText(
    "Discuss one clue",
  );
  await expect(host.locator(".lobby-start .primary")).toBeEnabled();
  await next(host);
  const original: string[] = [];
  for (const n of turns) {
    await phase(visitor, "first");
    await expect(visitor.getByRole("timer")).toHaveCount(0);
    await cast(visitor, 0);
    await next(host);
    for (const p of [visitor, host]) {
      await phase(p, "discuss");
      await expect(p.locator(".call-clue")).toBeVisible();
      await expect(p.locator(".discuss-question")).toHaveText(/\?\s*$/);
      await expect(
        p.locator("button.call-choice,.vote-bar,.call-ticket"),
      ).toHaveCount(0);
    }
    const clue = await visitor.locator(".call-clue p").textContent();
    original.push(clue!);
    await visitor.keyboard.press("b");
    if (n === 0) {
      await host.reload();
      await expect(button(host, "Open final vote")).toBeVisible();
      await visitor.reload();
      await phase(visitor, "discuss");
    }
    await next(host);
    await phase(visitor, "final");
    await expect(visitor.locator(".call-clue p")).toHaveText(clue!);
    await expect(visitor.locator(".call-choice.prior")).toHaveAttribute(
      "data-fix",
      "0",
    );
    await expect(visitor.locator("button.call-choice")).toHaveCount(2);
    await cast(visitor, 1);
    await next(host);
    await phase(visitor, "reveal");
    await expect(visitor.locator(".upcoming")).toHaveText("Waiting for host");
    await expect(visitor.locator(".vote-bars")).toContainText("1 switched");
    if (n === 0) {
      await button(host, "Replay votes").click();
      await expect(host.getByRole("dialog")).toContainText("Your room");
      await expect(host.locator(".vote-match")).toHaveCount(0);
      await expect(host.getByRole("dialog")).not.toContainText("scripted");
      await button(host, "Back to the room").click();
      await button(visitor, "Replay votes").click();
      await expect(visitor.locator(".vote-match")).toContainText(
        "Included in the room totals.",
      );
      await expect(visitor.getByRole("dialog")).toContainText("1 switched.");
    }
    await next(host);
    await expect(visitor.locator(".vote-replay")).toHaveCount(0);
  }
  await phase(visitor, "complete");
  const spectator = await context.newPage();
  await spectator.goto(invite);
  await expect(spectator.locator(".group-log")).toBeVisible();
  await button(visitor, "Watch delivery").click();
  await expect(visitor.locator(".delivery-picks")).toContainText("You A → B");
  await expect(host.locator(".delivery-dialog")).toHaveCount(0);
  await button(spectator, "Watch delivery").click();
  await expect(spectator.locator(".delivery-picks")).toContainText(
    "of 1 picked",
  );
  await expect(spectator.locator(".delivery-picks")).not.toContainText("You");
  await button(host, "Play the flip side").click();
  await button(host, "Keep results").click();
  await phase(visitor, "complete");
  await button(host, "Play the flip side").click();
  await button(host, "Reset for rematch").click();
  for (const p of [visitor, spectator])
    await expect(p.locator(".delivery-dialog")).toHaveCount(0);
  await expect(host.locator(".lobby-start")).toContainText("2 voters joined");
  await expect(host.locator(".voting-invite a")).toHaveAttribute(
    "href",
    invite,
  );
  for (const p of [visitor, spectator]) {
    await expect(p.locator(".call-headline")).toHaveText("The flip side.");
    await expect(p.locator(".ledger-row,.call-clue,.vote-bars")).toHaveCount(0);
  }
  await next(host);
  for (const n of turns) {
    for (const p of [visitor, spectator]) {
      await phase(p, "first");
      await expect(p.locator(".call-headline")).toHaveText(calls[n].title);
      await expect(p.locator(".call-choice.voted")).toHaveCount(0);
      await cast(p, 1);
    }
    await next(host);
    await phase(visitor, "discuss");
    await expect(visitor.locator(".call-clue p")).not.toHaveText(original[n]);
    await next(host);
    await phase(spectator, "final");
    await cast(spectator, 0);
    await cast(visitor, 0);
    await next(host);
    await phase(visitor, "reveal");
    await expect(visitor.locator(".vote-bars")).toContainText("2 switched");
    await next(host);
  }
  await phase(visitor, "complete");
  await host.reload();
  for (const p of [host, visitor, spectator]) {
    const summary = p.locator(".combined-score");
    if (p === host) {
      await expect(p.locator(".final-pair")).toContainText("Echo 5/6");
      await expect(summary).toContainText("This order");
    } else {
      await expect(summary).toContainText("Last two ordersRoom");
      await expect(summary).toContainText("Echo 5/6");
      await expect(p.locator(".final-pair")).toContainText("You");
    }
    await button(p, "Compare orders").click();
    const pair = p.locator(".compare-order");
    await expect(pair.first()).toContainText(original[0]);
    await expect(pair.first()).toContainText("/1 right");
    await expect(pair.last()).toContainText("/2 right");
    await expect(p.locator(".comparison")).toContainText("Voters can differ");
    await expect(p.locator(".comparison")).not.toContainText("You");
    await button(p, "Back to results").click();
    await button(p, p === host ? "Room results" : "Save results").click();
    const picture = p.locator(".slip-art img");
    if (p === host) {
      await expect(picture).toHaveAttribute("alt", /Two orders.*Room \d of 6/);
      await button(p, "This order").click();
      await expect(picture).toHaveAttribute("alt", /Room \d of 3/);
    } else {
      await expect(button(p, "Both orders")).toHaveCount(0);
      await expect(picture).toHaveAttribute("alt", /Player \d of 3/);
    }
    await button(p, "Close dialog").click();
  }
  await end(host);
});
