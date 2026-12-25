import { test, expect, type Page } from "@playwright/test";

// A browser may scroll a clipped control into view before a test click. Check
// the actual hit targets at rest, including the edge of a scrolling panel.
const sizes = [
  [320, 568],
  [480, 320],
  [568, 320],
  [640, 360],
  [667, 375],
  [701, 400],
  [740, 360],
  [812, 375],
  [390, 844],
];

async function check(
  page: Page,
  action: string,
  map = true,
  viewports = sizes,
) {
  await page.locator(action).first().waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      document.querySelector(".rail")?.scrollTo(0, 0);
    });
    await expect
      .poll(
        async () =>
          page.evaluate(
            ({ action, map }) => {
              const output: string[] = [];
              if (document.documentElement.scrollWidth > window.innerWidth)
                output.push("horizontal overflow");
              const city = document.querySelector(".first-call .bounds");
              if (city) {
                const area = city.getBoundingClientRect();
                // A portrait bottom inset once squeezed the WebGL camera
                // to a 23px strip on rotation. All buttons still worked.
                if (area.height < (innerWidth > innerHeight ? 190 : 110))
                  output.push("city collapsed to " + area.height + "px");
              }
              const pins = Array.from(
                document.querySelectorAll<HTMLElement>(".pin"),
              );
              if (map && pins.length !== 5) output.push("missing service");
              const targets = Array.from(
                document.querySelectorAll<HTMLElement>(action),
              );
              if (!targets.length) output.push("missing action");
              for (const el of [...targets, ...pins]) {
                const r = el.getBoundingClientRect();
                if (el.getAttribute("disabled") !== null) continue;
                const at = (y: number) =>
                  el.contains(
                    document.elementFromPoint(r.left + r.width / 2, y),
                  );
                if (!at(r.top + 3) || !at(r.bottom - 3))
                  output.push(
                    el.dataset.node ?? el.textContent ?? "clipped control",
                  );
              }
              const activity = document.querySelector<HTMLElement>(".history");
              const orbit = document.querySelector<HTMLElement>(".orbit");
              if (activity?.offsetWidth && orbit?.offsetWidth) {
                const a = activity.getBoundingClientRect(),
                  o = orbit.getBoundingClientRect();
                if (a.right > o.left && a.bottom > o.top && a.top < o.bottom)
                  output.push("city controls cover the log");
              }
              return output;
            },
            { action, map },
          ),
        { message: action + " at " + width + "x" + height, timeout: 2700 },
      )
      .toEqual([]);
  }
}

test("short and rotated phones keep the first repair and guide controls in view", async ({
  page,
}) => {
  await page.goto("./");
  await check(
    page,
    ".opening button, .first-call .header button:not(.fullscreen)",
    false,
  );
  await page.getByRole("button", { name: "All modes" }).click();
  await check(
    page,
    ".launch-button, .launch-options button, .record button",
    false,
  );
  await page.getByRole("button", { name: "Start incident" }).click();
  await check(page, ".first-look button");
  await page.locator("[data-node=payments]").click();
  await check(page, ".repair");
  await page.locator(".repair").click();
  await check(page, ".outcome .primary");
  await page.goto("./#demo");
  const controls =
    ".choose-run, .lesson-card .primary, .lesson-card .player button, .lesson-crew button";
  await check(page, controls);
  await page.goto("./#demo/north?step=2");
  await expect(page.locator(".lesson-note")).toContainText("cost 30 seconds");
  await check(page, controls, true, [
    ...sizes,
    [320, 601],
    [428, 731],
    [428, 801],
    [619, 570],
    [701, 551],
    [701, 730],
  ]);
});

test("the first landscape layout moves the city labels off the replay controls", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 380, height: 760 });
  await page.goto("./#demo/north?step=8");
  const play = page.getByRole("button", { name: "Play", exact: true });
  await expect(play).toBeVisible();
  await expect(page.locator(".lesson-note")).toContainText(
    "entrance was already open",
  );
  await page.evaluate(() => document.fonts.ready);
  // Sample the first layout, before another graphics frame can conceal a
  // stale hit target. Check the icon as well as the centre of the button.
  await play.evaluate((button) => {
    const city = document.querySelector(".city")!;
    const observer = new ResizeObserver(() => {
      if (innerWidth <= innerHeight) return;
      observer.disconnect();
      button.scrollIntoView({ block: "center", behavior: "instant" });
      const r = button.getBoundingClientRect();
      const clear = [0.12, 0.42, 0.5, 0.88].every((x) =>
        button.contains(
          document.elementFromPoint(r.left + r.width * x, r.top + r.height / 2),
        ),
      );
      button.setAttribute(
        "data-first-layout",
        clear && !document.querySelector(".app")?.scrollTop
          ? "clear"
          : "blocked",
      );
    });
    observer.observe(city);
  });
  await page.setViewportSize({ width: 691, height: 350 });
  await expect(play).toHaveAttribute("data-first-layout", "clear");
  await play.click();
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
});

test("private picks and the next test stay reachable on a small or rotated screen", async ({
  page,
}) => {
  const list = [
    ...sizes,
    [428, 510],
    [375, 667],
    [768, 1024],
    [801, 510],
    [1024, 768],
  ];
  await page.goto("./#call");
  for (const t of [0, 1, 2]) {
    await expect(page.locator(".call-stage")).toHaveAttribute(
      "data-stop",
      String(t),
    );
    await check(page, ".call-choice", false, list);
    await page.keyboard.press("2");
    await expect(page.locator(".call-clue")).toBeVisible();
    await check(page, ".call-choice", false, list);
    await page.keyboard.press("a");
    await check(page, ".reveal-actions button", false, list);
    await page.keyboard.press("Enter");
  }
  await check(
    page,
    ".ledger-row,.score-actions button,.watch-delivery",
    false,
    list,
  );
  await page.locator(".watch-delivery").click();
  await check(
    page,
    ".delivery-layout button:not(.delivery-return)",
    false,
    list,
  );
  await page.keyboard.press("End");
  await check(
    page,
    ".delivery-layout button:not(.delivery-return)",
    false,
    list,
  );
  await page.keyboard.press("Escape");
});

test("a short voting screen still shows its countdown and every decision", async ({
  page: host,
  context,
}) => {
  test.setTimeout(70000);
  const voter = await context.newPage();
  const small = [
    ...sizes,
    [428, 510],
    [480, 620],
    [702, 575],
    [801, 510],
    [1024, 768],
    [1366, 820],
  ];
  await host.goto("./#host");
  await host.getByRole("button", { name: "60 sec" }).click();
  await host.getByRole("button", { name: "Create vote room" }).click();
  const link = await host.locator(".voting-invite a").getAttribute("href");
  await voter.goto(link!);
  await expect(host.locator(".lobby-start .primary")).toBeEnabled();
  await check(host, ".lobby-start button,.voting-invite a", false, small);
  await host.locator(".lobby-start .primary").press("Enter");
  for (const i of [0, 1, 2]) {
    await expect(voter.locator(".call-stage")).toHaveAttribute(
      "data-stop",
      String(i),
    );
    await expect(voter.locator("button.call-choice")).toHaveCount(2);
    await voter.keyboard.press("b");
    await expect(voter.locator(".call-choice.voted")).toBeVisible();
    await host.locator(".vote-status .primary").press("Enter");
    await expect(voter.locator(".call-clue")).toBeVisible();
    await check(host, ".vote-status .primary,.vote-meter", false, small);
    await check(voter, "button.call-choice,.vote-meter", false, small);
    await voter.keyboard.press("a");
    await expect(voter.locator(".call-choice.voted")).toBeVisible();
    await host.locator(".vote-status .primary").press("Enter");
    await check(host, ".room-next,.inspect-tests", false, small);
    await check(voter, ".upcoming,.inspect-tests", false, small);
    await host.locator(".room-next").press("Enter");
  }
  await check(
    host,
    ".score-actions button,.ledger-row,.watch-delivery",
    false,
    small,
  );
  await host.getByRole("button", { name: "Close this room" }).click();
  await host.getByRole("button", { name: "Close and clear votes" }).click();
  await expect(voter.locator(".call-headline")).toHaveText("Room closed.");
});
