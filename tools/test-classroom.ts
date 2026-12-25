// Exercise a local build with real tabs. WebKit, Firefox and Chrome all
// open the invitation and vote through the game, with separate tab storage.
// The full room needs considerably more memory than the default check.
import {
  chromium,
  firefox,
  webkit,
  expect,
  type Page,
  type Browser,
} from "@playwright/test";
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
import { replayPick } from "./scripted-vote";
import { classReport, type Sample } from "./classroom-report";
import { turns, type Clue, type Choice } from "../game/calls";
import { recordedVotes } from "../game/voteReplay";
import { testBoth } from "../lab/calls";
const args = process.argv.slice(2);
assert(
  !args.length ||
    (args.length === 1 && ["--full", "--report"].includes(args[0])),
  "Use --full for 64 voters or --report for 64 voters and a local HTML report.",
);
const N = args.length ? 64 : 8;
const report = args[0] === "--report";
const base = "http://127.0.0.1:3211/";
const online = await fetch(base, {
  redirect: "error",
  signal: AbortSignal.timeout(4000),
});
assert(
  online.ok && (await online.text()).includes("<title>Blackout"),
  "Run npm run stage first.",
);
const started = Date.now();
const log = (...msg: unknown[]) =>
  console.log(Date.now() - started + "ms", ...msg);
const errors: string[] = [];
let created = 0,
  restored = 0,
  ballots = 0;
const suite: Browser[] = [];
const engines = ["Chromium", "Firefox", "WebKit"];
const dimensions = [
  [390, 844],
  [320, 568],
  [412, 915],
  [360, 720],
  [768, 1024],
  [844, 390],
  [430, 932],
  [375, 667],
];
const people: Page[] = [];
const person = (i: number) =>
  i < 0 ? 0 : i % 16 === 0 ? 2 : i % 16 === 1 ? 1 : 0;
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const stage = (page: Page, name: string) =>
  page.locator('.call-stage[data-phase="' + name + '"]').waitFor();
async function between<T>(
  items: T[],
  size: number,
  work: (item: T, i: number) => Promise<void>,
) {
  for (let i = 0; i < items.length; i += size)
    await Promise.all(items.slice(i, i + size).map((x, j) => work(x, i + j)));
}
async function load(i: number, url: string) {
  const [width, height] =
    i < 0 ? [1366, 768] : dimensions[i % dimensions.length];
  const p = await suite[person(i)].newPage({
    viewport: { width, height },
    reducedMotion: "reduce",
    hasTouch: i >= 0,
    deviceScaleFactor: 1,
    serviceWorkers: "block",
  });
  created++;
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("crash", () => errors.push("Browser tab crashed"));
  p.on("request", (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(base))
      errors.push("Unexpected HTTP host");
  });
  await p.addInitScript(() =>
    localStorage.setItem("blackout:v2:display", "flat"),
  );
  await p.goto(url);
  return p;
}
const next = (h: Page) =>
  h
    .locator(
      ".lobby-start .primary:enabled,.vote-status .primary:enabled,.room-next:enabled",
    )
    .press("Enter");
async function restore(p: Page, phase: string) {
  await p.reload();
  await stage(p, phase);
  restored++;
}
const amount = (list: Choice[]) => list.filter((c) => c === 0).length;
// Screens come only from this script's private, disposable room. No
// storage keys, network messages, personal profiles or real users are read.
const screens: Sample[] = [];
async function capture(phase: "first" | "final" | "reveal", answers: Choice[]) {
  await between(people, 4, async (page, i) => {
    if (phase === "first") {
      const size = page.viewportSize()!;
      screens[i] = {
        ...size,
        engine: engines[person(i)],
        initial: answers[i],
        chosen: answers[i],
        first: "",
        final: "",
        reveal: "",
      };
    }
    if (phase === "final") screens[i].chosen = answers[i];
    screens[i][phase] = (
      await page.screenshot({ type: "jpeg", quality: 83 })
    ).toString("base64");
  });
}
let host: Page | undefined,
  watch: Page | undefined,
  closed = false;
async function close(h: Page) {
  await button(h, "Blackout, back to menu").click({ timeout: 5000 });
  await button(h, "Close and clear votes").click({ timeout: 5000 });
  await expect(h.locator(".call-headline")).toHaveText("Room closed.");
  closed = true;
}
try {
  suite.push(
    await chromium.launch({ channel: process.env.CI ? undefined : "chrome" }),
  );
  suite.push(await firefox.launch());
  suite.push(await webkit.launch());
  const h = (host = await load(-1, base + "#host"));
  await button(h, "Discuss").click();
  await button(h, "Create vote room").click();
  await h.locator(".big-code").waitFor();
  const invite = (await h.locator(".voting-invite a").getAttribute("href"))!;
  assert(
    invite.startsWith(base + "#vote/") && invite.length === base.length + 12,
  );
  log("host ready", N);
  await between(
    Array.from({ length: N }, (_, i) => i),
    4,
    async (i) => {
      const p = (people[i] = await load(i, invite));
      await p.locator(".vote-wait").waitFor();
      if (i % 8 === 7) log(i + 1, "browser voters");
    },
  );
  await expect(h.locator(".lobby-start")).toContainText(N + " voters joined");
  if (N === 64) {
    watch = await load(66, invite);
    await expect(watch.locator(".call-headline")).toHaveText("Room full.");
  }
  const all = [h, ...people, ...(watch ? [watch] : [])];
  const initial: string[] = [];
  let roomScore = 0;
  for (let round = 0; round < 2; round++) {
    const scores = people.map(() => 0);
    await next(h);
    for (const turn of turns) {
      let success: Choice = 0;
      let evidence: Clue | null = null;
      let first: Choice[] = [],
        final: Choice[] = [];
      for (const phase of ["first", "final"] as const) {
        await Promise.all(all.map((p) => stage(p, phase)));
        const inRound = phase === "first" ? first : final;
        if (phase === "first" && turn === 0) {
          const lost = people[2];
          await lost.context().setOffline(true);
          await expect(
            lost.locator("button.call-choice").first(),
          ).toBeDisabled();
          await lost.context().setOffline(false);
          await expect(lost.locator("button.call-choice").first()).toBeEnabled({
            timeout: 17000,
          });
          restored++;
        }
        if (watch)
          await expect(watch.locator("button.call-choice")).toHaveCount(0);
        const start = Date.now();
        await Promise.all(
          people.map(async (p, i) => {
            const vote = replayPick(i, turn, evidence);
            inRound[i] = vote;
            if (phase === "final") {
              await expect(p.locator(".call-choice.prior")).toHaveAttribute(
                "data-fix",
                String(first[i]),
              );
              scores[i] += Number(vote === success);
            }
            // Send an actual touch on the two controls. Test the keys too.
            if ((i + turn) % 4 === 0) await p.keyboard.press(vote ? "b" : "a");
            else await p.locator("button.call-choice").nth(vote).tap();
            await expect(p.locator(".call-choice.voted")).toHaveAttribute(
              "data-fix",
              String(vote),
              { timeout: 18000 },
            );
            ballots++;
          }),
        );
        await expect(h.locator(".vote-meter")).toContainText(
          N + " / " + N + " voted",
          { timeout: 18000 },
        );
        log(
          "order",
          round + 1,
          "stop",
          turn + 1,
          phase,
          ballots,
          "accepted. Batch",
          Date.now() - start,
          "ms",
        );
        await Promise.all(
          all.map(async (p) =>
            assert.equal(await p.locator(".vote-bar,.call-ticket").count(), 0),
          ),
        );
        const i = (round * 3 + turn + (phase === "first" ? 0 : 3)) % N;
        await restore(people[i], phase);
        await expect(people[i].locator(".call-choice.voted")).toHaveAttribute(
          "data-fix",
          String(inRound[i]),
        );
        if (report && !turn && !screens[0]?.reveal)
          await capture(phase, inRound);
        await next(h);
        if (phase === "first") {
          await Promise.all(all.map((p) => stage(p, "discuss")));
          if (turn === 0) await restore(h, "discuss");
          const clue = await h.locator(".call-clue p").innerText();
          const examples = await Promise.all([
            testBoth(0, turn),
            testBoth(7, turn),
          ]);
          const correct = examples.find((row) => row.clue.detail === clue);
          assert(correct);
          success = correct.success;
          evidence = correct.clue;
          if (round) assert.notEqual(clue, initial[turn]);
          else initial.push(clue);
          await Promise.all(
            all.map(async (p) => {
              assert.equal(await p.locator(".call-clue p").innerText(), clue);
              assert.equal(
                await p
                  .locator("button.call-choice,.vote-bar,.call-ticket")
                  .count(),
                0,
              );
            }),
          );
          // Allow a distinct gesture on the new ballot. Mobile browsers
          // can report two single taps for one double tap.
          await pause(650);
          await next(h);
        }
      }
      await Promise.all(all.map((p) => stage(p, "reveal")));
      if (final.filter((n) => n === success).length > N / 2) roomScore++;
      const switches = first.filter((v, i) => v !== final[i]).length;
      if (N === 64) {
        const sample = recordedVotes(turn, success);
        assert.deepEqual(
          [amount(first), amount(final), switches],
          [sample.firstA, sample.finalA, sample.aToB + sample.bToA],
        );
      }
      const events = await Promise.all(
        all.map(async (p) => {
          const bars = await p
            .locator(".vote-bar")
            .evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
          assert.equal(bars.length, 2);
          for (const [i, list] of [first, final].entries())
            assert(
              bars[i]?.includes(
                "A received " +
                  amount(list) +
                  ". B received " +
                  (N - amount(list)),
              ),
            );
          await expect(p.locator(".vote-bars")).toContainText(
            switches + " switched",
          );
          await button(p, "Inspect tests").click();
          const entry = await p
            .locator(".test-event code")
            .first()
            .textContent();
          await button(p, "Close dialog").click();
          return entry;
        }),
      );
      assert.equal(new Set(events).size, 1);
      assert.match(events[0]!, /^Event [0-9a-f]{32}$/);
      await button(h, "Replay votes").click();
      await expect(h.getByRole("dialog")).toContainText("Your room");
      if (switches)
        await expect(h.getByRole("dialog")).toContainText(
          switches + " switched.",
        );
      if (report && !turn && success === 0) await capture("reveal", final);
      log(
        "same clue, both splits,",
        switches,
        "switches and one shared event confirmed in",
        all.length,
        "tabs",
      );
      await button(h, "Back to the room").click();
      await next(h);
    }
    await Promise.all(all.map((p) => stage(p, "complete")));
    await Promise.all(
      people.map((p, i) =>
        expect(p.locator(".final-pair>div").first()).toContainText(
          scores[i] + "/3",
        ),
      ),
    );
    log("private scores match", scores.length, "tabs");
    if (round === 1) {
      // Only the host and spectator headline the combined room score.
      // Each voter should keep their own latest result above those totals.
      await Promise.all(
        all.map(async (p) => {
          const result = p.locator(
            p === h || p === watch ? ".final-pair" : ".combined-score",
          );
          await expect(result).toContainText("Room " + roomScore + "/6");
          await expect(result).toContainText("Echo 5/6");
        }),
      );
      log(
        "Both orders",
        roomScore,
        "room points, 5 for Echo in",
        all.length,
        "tabs",
      );
    }
    if (!round) {
      await button(h, "Play the flip side").click();
      await button(h, "Reset for rematch").click();
      await expect(h.locator(".lobby-start")).toContainText(
        N + " voters joined",
      );
      await expect(h.locator(".voting-invite a")).toHaveAttribute(
        "href",
        invite,
      );
    }
  }
  await close(h);
  await Promise.all(
    all.map((p) =>
      expect(p.locator(".call-headline")).toHaveText("Room closed.", {
        timeout: 15000,
      }),
    ),
  );
  assert.equal(ballots, 12 * N);
  assert.deepEqual(errors, []);
  log(
    "PASS",
    created,
    "tabs,",
    ballots,
    "browser ballots,",
    restored,
    "resumes, all tabs closed the room",
  );
  if (report)
    log(
      "Local room report",
      await classReport({ started, restored, ballots, screens }),
    );
} finally {
  if (host && !closed) await close(host).catch(() => {});
  await Promise.all(suite.map((b) => b.close()));
}
