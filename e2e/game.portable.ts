import { readFile, copyFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { test, expect, type Page } from "@playwright/test";
import { incidentIds, briefs } from "../game/catalog";
import { blackouts, isBlackout } from "../game/blackouts";
import { recording } from "../game/echo";

const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();

async function disconnected(page: Page, clip = false) {
  const observed: string[] = [];
  page.on("pageerror", (error) => observed.push(error.message));
  page.on("request", (r) => {
    if (!/^(?:file|data|blob):/.test(r.url())) observed.push(r.url());
  });
  page.on("websocket", () => observed.push("WebSocket"));
  page.on("console", (message) => {
    if (/content.security.policy/i.test(message.text()))
      observed.push(message.text().slice(0, 140));
  });
  await page.context().setOffline(true);
  const copy = test.info().outputPath("Blackout offline #1 (en).html");
  await copyFile(
    clip ? "release/Blackout-Challenge.html" : "release/Blackout.html",
    copy,
  );
  await page.goto(pathToFileURL(copy).href);
  if (clip) await expect(page.locator(".clip-preview")).toBeVisible();
  else {
    await press(page, "All modes");
    await expect(
      page.getByRole("button", { name: "Start incident" }),
    ).toBeVisible();
  }
  return observed;
}

test("the playable film opens a saved practice attempt without fetching media", async ({
  page,
}) => {
  const observed = await disconnected(page, true);
  const video = page.locator("video");
  await page.getByRole("button", { name: /Watch 0:10/ }).click();
  await expect
    .poll(() =>
      video.evaluate(
        (v: HTMLVideoElement) => v.currentSrc.startsWith("data:") || !!v.error,
      ),
    )
    .toBe(true);
  await page.getByRole("link", { name: "Play Echo’s mistake" }).click();
  await expect(page.locator("#challenge, video, #clip-assets")).toHaveCount(0);
  await expect(page.locator(".lesson-note")).toContainText("30 seconds");
  await press(page, "Take over here");
  await expect(page.locator(".brief")).toContainText("test 2");
  await page.reload();
  for (const name of ["database", "cache", "workers"]) {
    await page.locator("[data-node=" + name + "]").click();
    await page.locator(".repair").click();
    await expect(page.locator(".reading")).toHaveCount(0);
  }
  await expect(page.locator(".win")).toContainText("one fewer repair");
  expect(observed).toEqual([]);
});

test("a cold file supports typed repairs, reload, sound and reports without any connections", async ({
  page,
}) => {
  const errors = await disconnected(page);
  await expect(page.getByRole("button", { name: "Play together" })).toHaveCount(
    0,
  );
  await expect(page.locator(".daily")).toHaveCount(0);
  await press(page, "Settings");
  await expect(page.locator(".offline")).toHaveCount(0);
  const url = await page
    .getByRole("link", { name: "Licenses" })
    .getAttribute("href");
  expect(url?.startsWith("data:text/plain;base64,")).toBeTruthy();
  const notices = Buffer.from(url!.split(",")[1], "base64").toString();
  for (const item of [
    "three",
    "react",
    "@fontsource/anton",
    "@fontsource/ibm-plex-mono",
    "@fontsource-variable/inter",
  ])
    expect(notices).toContain("## " + item + " -");
  await press(page, "Done");
  await press(page, "Enable sound");
  await press(page, "Mute sound");
  await press(page, "Start incident");
  await press(page, "Commands");
  await expect(page.getByText("Start listening")).toHaveCount(0);
  await page.getByLabel("Your command").fill("roll back payments");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Roll back payments" })
    .click();
  await expect(page.locator(".score")).toContainText("1 repair");
  const result = await page.locator(".score").innerText();
  await page.reload();
  expect(await page.locator(".score").innerText()).toBe(result);
  await press(page, "Incident report");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Save report" }).click(),
  ]);
  const report = await readFile(await download.path(), "utf8");
  expect(report).toContain("npm run reproduce -- checkout payments");
  expect(report).not.toContain("file:");
  await press(page, "Scorecard");
  await expect(page.locator(".scorecard img")).toHaveAttribute(
    "alt",
    /Power restored/,
  );
  expect(
    await page
      .locator(".scorecard img")
      .evaluate((img: HTMLImageElement) => img.naturalWidth),
  ).toEqual(1600);
  expect(errors).toEqual([]);
});

test("every recording is reachable from the guide in a disconnected file", async ({
  page,
}) => {
  test.setTimeout(90000);
  const errors = await disconnected(page);
  await press(page, "Guided demo");
  const chooser = page.getByRole("button", { name: /Choose recording/ });
  const rows = page.locator(".recorded-runs");
  for (const id of [...incidentIds, ...blackouts]) {
    await chooser.click();
    await expect(rows.locator("[aria-current]")).toHaveCount(1);
    const custom = isBlackout(id);
    await press(page, custom ? "Outages · 23" : "Incidents · 6");
    const name = briefs[id].title.replace(/ outage$/, "");
    await rows.getByRole("button", { name: new RegExp("^" + name) }).click();
    await expect(page).toHaveURL(new RegExp("#demo/" + id + "\\?step=0$"));
    await expect(chooser).toHaveText(briefs[id].title);
    await expect(page.getByRole("slider")).toHaveValue("0");
    await expect(page.getByRole("slider")).toHaveAttribute(
      "max",
      String(recording(id).moves.length),
    );
    await expect(page.locator(".lesson-crew")).toHaveCount(0);
  }
  await chooser.click();
  await page.getByRole("button", { name: /Play Echo’s mistake/ }).click();
  await expect(page.locator(".lesson-note")).toContainText("30 seconds");
  await press(page, "Take over here");
  await expect(page.locator(".brief")).toContainText("test 2");
  expect(errors).toEqual([]);
});

test("the file shares a puzzle by name without copying the path and can replay Echo offline", async ({
  page,
}) => {
  const clipboard: string[] = [];
  await page.exposeFunction("saveCopy", (value: string) =>
    clipboard.push(value),
  );
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: (text: string) =>
          (window as unknown as { saveCopy: (value: string) => void }).saveCopy(
            text,
          ),
      },
      configurable: true,
    });
  });
  const errors = await disconnected(page);
  await press(page, "Break the city");
  await press(page, "Clear faults");
  await page.locator("[data-switch=database]").click();
  await page.locator("[data-switch=workers]").click();
  await press(page, "Create outage");
  await press(page, "Copy outage name");
  await expect.poll(() => clipboard).toEqual(["North"]);
  await expect(page.locator(".send-link")).toHaveCount(0);
  await press(page, "Close dialog");
  await press(page, "Back to menu");
  const selector = page.getByLabel("Open outage by name");
  await expect(selector.locator("option")).toHaveCount(24);
  await selector.click({ trial: true });
  await selector.selectOption({ label: "North" });
  await expect(page).toHaveURL(/#puzzle\/north$/);
  await press(page, "Start challenge");
  for (const district of ["database", "cache", "workers"]) {
    await page.locator("[data-node=" + district + "]").click();
    await page.locator(".repair").click();
    await expect(page.locator(".reading")).toHaveCount(0);
  }
  await expect(page.locator(".rival-result")).toContainText("Beat Echo");
  await page.locator(".rival-result").click();
  await expect(
    page.locator(".comparisons .route-steps").last().locator(".down"),
  ).toHaveCount(2);
  const decision = page.locator(".review-move").nth(1);
  await expect(decision).toHaveAttribute("href", "#demo/north?step=2");
  const [guide] = await Promise.all([
    page.context().waitForEvent("page"),
    decision.click(),
  ]);
  try {
    await expect(guide.locator(".lesson-note")).toContainText("30 seconds");
    expect(guide.url()).toBe(page.url().split("#")[0] + "#demo/north?step=2");
    expect(await guide.evaluate(() => window.opener === null)).toBe(true);
  } finally {
    await guide.close();
  }
  await press(page, "Done");
  await press(page, "Blackout, back to menu");
  await press(page, "How to play");
  await press(page, "Watch a guided drill");
  await press(page, "Take over here");
  await expect(page.locator(".brief")).toContainText("You took over at test 1");
  expect(errors).toEqual([]);
});

test("an offline report can undo a wasted repair and still return to the original", async ({
  page,
}) => {
  const errors = await disconnected(page);
  await press(page, "Start incident");
  const act = async (id: string) => {
    await page.locator("[data-node=" + id + "]").click();
    await page.locator(".repair").click();
    await expect(page.locator(".reading")).toHaveCount(0);
  };
  await act("gateway");
  await act("payments");
  await expect(page.locator(".score")).toContainText("1 miss");
  const original = await page.locator(".score").innerText();
  await press(page, "Incident report");
  await press(page, "Retry from test 1");
  await expect(page.locator(".brief")).toContainText("Rewound to test 1");
  await act("payments");
  await press(page, "Compare repairs");
  await expect(page.getByRole("dialog")).toContainText(
    "entrance was already open",
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Previous results" })
    .click();
  await expect(page.locator(".score")).toHaveText(original, {
    useInnerText: true,
  });
  expect(errors).toEqual([]);
});

test("Make the call and the opposite shipment work entirely in the offline file", async ({
  page,
}) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem("blackout:v2:display", "flat");
    } catch {
      /* file origins may not have storage */
    }
  });
  const observed = await disconnected(page);
  await press(page, "Make the call");
  await expect(page.getByRole("button", { name: "Host a vote" })).toHaveCount(
    0,
  );
  const first: string[] = [];
  const played: string[] = [];
  for (const pass of [0, 1]) {
    for (const i of [0, 1, 2]) {
      await expect(page.locator(".call-stage")).toHaveAttribute(
        "data-phase",
        "first",
      );
      await page.keyboard.press("b");
      const clue = page.locator(".call-clue");
      await expect(clue).toBeVisible();
      if (pass === 0) first.push(await clue.innerText());
      else expect(await clue.innerText()).not.toBe(first[i]);
      await page.keyboard.press("a");
      await expect(page.locator(".call-ticket")).toHaveCount(2);
      if (i === 0) {
        await page.locator(".vote-open").click();
        await expect(page.getByRole("dialog")).toContainText(
          "64 scripted voters",
        );
        await expect(page.locator(".vote-match")).toContainText("You matched");
        await press(page, "Back to your order");
        await press(page, "Inspect tests");
        await expect(page.locator(".test-event")).toContainText("Sentry");
        await press(page, "Echo");
        await expect(page.locator(".test-echo")).toContainText("Qwen4");
        await press(page, "Close dialog");
      }
      await page.locator(".reveal-actions .primary").click();
    }
    await expect(page.locator(".order-ledger")).toBeVisible();
    played.push(new URL(page.url()).hash);
    if (pass === 1) {
      await expect(page.locator(".final-pair")).toContainText("You 3/6");
      await expect(page.locator(".final-pair")).toContainText("Echo 5/6");
    }
    await press(page, "Watch delivery");
    await expect(page.locator(".delivery-sequence button")).toHaveCount(7);
    await press(page, "Departure");
    if (await page.locator(".city[data-engine=flat]").count()) {
      await expect(page.locator(".delivery-still")).toBeVisible();
      await expect(page.locator(".delivery-still")).toHaveJSProperty(
        "naturalWidth",
        1120,
      );
    }
    await expect(page.locator(".delivery-caption h2")).toHaveText(
      "Order shipped.",
    );
    await press(page, "Close replay");
    await expect(
      page.getByRole("button", { name: "Share this order" }),
    ).toHaveCount(0);
    await press(page, "Save results");
    await expect(page.locator(".slip-art img")).toHaveJSProperty(
      "naturalWidth",
      1080,
    );
    await expect(page.getByRole("button", { name: "Copy link" })).toHaveCount(
      0,
    );
    await expect(page.locator(".slip-opt")).toHaveCount(0);
    if (pass === 1) {
      const card = page.locator(".slip-art img");
      await expect(card).toHaveAttribute("alt", /Two orders.*Player 3 of 6/);
      await press(page, "This order");
      await expect(card).toHaveAttribute("alt", /Player \d of 3/);
      await press(page, "Both orders");
      await expect(card).toHaveAttribute("alt", /Two orders.*Player 3 of 6/);
    }
    await press(page, "Debrief");
    await expect(
      page.getByRole("link", { name: "Save debrief" }),
    ).toBeVisible();
    await press(page, "Verify");
    await press(page, "Rerun 6 tests");
    const result = page.locator(".rerun-result");
    await expect(result).toContainText("All 6 outcomes match");
    await expect(result).toContainText("Your browser");
    await press(page, "Close dialog");
    if (pass === 0) await press(page, "Play the flip side");
  }
  await press(page, "Compare orders");
  await expect(page.locator(".comparison tbody tr td:last-child")).toHaveText([
    "3/6",
    "5/6",
  ]);
  await expect(page.locator(".both-right")).toContainText("You 0/3");
  await press(page, "Back to results");
  await press(page, "New order");
  await expect(page.locator(".call-stage")).toHaveAttribute(
    "data-phase",
    "first",
  );
  expect(new Set([...played, new URL(page.url()).hash]).size).toBe(3);
  await expect(
    page.locator(".combined-score,.call-clue,.compare-trigger"),
  ).toHaveCount(0);
  expect(observed).toEqual([]);
});

test("the short payment film travels in the offline game without the walkthrough", async ({
  page,
}) => {
  const observed = await disconnected(page);
  await page.evaluate(() => (location.hash = "#film"));
  await expect(page.locator(".cinema-hit")).toBeVisible();
  await expect(page.locator(".cinema-switch")).toHaveCount(0);
  const video = page.locator(".cinema-frame video");
  const supported = await video.evaluate((el: HTMLVideoElement) => {
    el.muted = true;
    return !!el.canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"');
  });
  await page.locator(".cinema-hit").click();
  if (supported) {
    await expect
      .poll(() =>
        video.evaluate((e: HTMLVideoElement) => Math.round(e.duration * 30)),
      )
      .toBe(191);
    await video.evaluate((el: HTMLVideoElement) => {
      el.currentTime = el.duration - 0.15;
    });
    await expect(page.locator(".cinema-info")).toContainText("Your turn");
  }
  await press(page, "Charge again");
  await expect(page.locator(".call-clue")).toContainText(
    "One $12.99 charge posted",
  );
  await page.reload();
  await expect(page.locator(".call-clue")).toContainText(
    "One $12.99 charge posted",
  );
  await page.keyboard.press("a");
  await expect(page.locator(".call-headline")).toHaveText("Paid just once.");
  expect(observed).toEqual([]);
});
