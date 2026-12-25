// Test a release build over actual wall time. Never connect to a public
// deployment or replace a developer's dist/. Use a temporary site and the
// local Convex process only. No mock clocks and no preset score records.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { build, preview } from "vite";
import {
  chromium,
  expect,
  type Page,
  type WebSocketRoute,
} from "@playwright/test";
import { districts, type District } from "../game/catalog";

const minutes = Number(process.argv[2] ?? 6);
assert(
  Number.isFinite(minutes) && minutes >= 0.1 && minutes <= 720,
  "Duration in minutes must be between 0.1 and 720.",
);
const dir = await mkdtemp(join(tmpdir(), "blackout-test-"));
const started = Date.now();
const stamp = (event: string, data: Record<string, number> = {}) =>
  console.log(
    JSON.stringify({
      utc: new Date().toISOString(),
      seconds: Number(((Date.now() - started) / 1000).toFixed(1)),
      event,
      ...data,
    }),
  );
const pageErrors: string[] = [];
async function press(page: Page, name: string) {
  await page.getByRole("button", { name, exact: true }).click();
}
async function repair(page: Page, node: District) {
  await page.locator('[data-node="' + node + '"]').click();
  await press(page, districts[node].action);
  await expect(page.locator(".reading")).toHaveCount(0, { timeout: 12000 });
}
try {
  await build({
    mode: "production",
    logLevel: "error",
    define: {
      "import.meta.env.VITE_CONVEX_URL": JSON.stringify(
        "http://127.0.0.1:3210",
      ),
      "import.meta.env.VITE_CONVEX_SITE_URL": JSON.stringify(
        "http://127.0.0.1:3211",
      ),
    },
    build: { outDir: dir, emptyOutDir: true },
  });
  const server = await preview({
    configFile: false,
    build: { outDir: dir },
    logLevel: "error",
    preview: { host: "127.0.0.1", port: 0, open: false },
  });
  try {
    const address = server.httpServer.address();
    assert(address && typeof address === "object");
    const root = "http://127.0.0.1:" + address.port + "/";
    const browser = await chromium.launch({
      channel: process.env.CI ? undefined : "chrome",
      headless: true,
    });
    const client = async (mobile = false) => {
      const page = await browser.newPage({
        reducedMotion: "reduce",
        viewport: mobile
          ? { width: 390, height: 844 }
          : { width: 1290, height: 810 },
      });
      page.setDefaultTimeout(18000);
      page.on("pageerror", (e) => pageErrors.push(e.message));
      await page.addInitScript(() => {
        localStorage.setItem("blackout:v2:display", "flat");
      });
      return page;
    };
    async function verifyDeadline() {
      const timed = await client();
      try {
        await timed.goto(root + "#menu");
        await press(timed, "Start incident");
        await timed.locator(".first-look").waitFor();
        const t = Date.now();
        stamp("timed incident opened");
        await timed.locator(".outcome.fail").waitFor({ timeout: 320000 });
        const age = Date.now() - t;
        assert(
          age >= 297000 && age <= 315000,
          "Deadline observed after " + age + " ms",
        );
        await expect(timed.locator(".score")).toContainText("$50,000");
        await timed.reload();
        await expect(timed.locator(".outcome.fail")).toBeVisible({
          timeout: 18000,
        });
        await press(timed, "Replay");
        await press(timed, "Next event");
        await expect(timed.locator(".frame")).toContainText("Drill ended");
        stamp("timer expired and persisted", { ageMs: age });
      } finally {
        await timed.close();
      }
    }
    async function exercisePractice() {
      const lead = await client(),
        peer = await client(true);
      let allow = true,
        socket: WebSocketRoute | undefined;
      await lead.routeWebSocket(
        (url) => url.hostname === "127.0.0.1" && url.port === "3210",
        async (route) => {
          if (!allow) {
            await route.close({
              code: 4001,
              reason: "Local reconnection test",
            });
            return;
          }
          socket = route;
          route.connectToServer();
        },
      );
      await lead.goto(root + "#menu");
      await press(lead, "Choose incident");
      await press(lead, "Practice");
      await lead.locator(".mission-row").nth(4).click();
      await lead.locator(".first-look").waitFor();
      assert(lead.url().includes("#room/"));
      const t = Date.now();
      await peer.goto(lead.url());
      await peer.locator(".first-look").waitFor();
      await expect(lead.locator(".invite span")).toHaveText("2/4");
      await repair(peer, "cache");
      await expect(lead.locator(".stats")).toContainText("9 tries left");
      stamp("practice session open with two seats");
      const until = t + minutes * 60000;
      const interval = Math.max(
        3000,
        Math.min(12 * 60000, Math.floor((minutes * 60000) / 4)),
      );
      const order = [
        "gateway",
        "workers",
        "database",
        "cache",
        "payments",
      ] as const;
      let interruptions = 0;
      while (true) {
        const node = order[interruptions % order.length];
        const peerPin = peer.locator("[data-node=" + node + "]");
        assert(socket);
        allow = false;
        await socket.close({ code: 4001, reason: "Local reconnection test" });
        await expect(lead.locator(".toast")).toContainText("Reconnecting", {
          timeout: 15000,
        });
        await peerPin.click();
        await expect(peer.locator(".reading h2")).toHaveText(
          districts[node].name,
        );
        allow = true;
        await expect(lead.locator(".toast")).toHaveCount(0, { timeout: 28000 });
        await expect(
          lead.locator("[data-node=" + node + "] small"),
        ).toContainText("Fox", { timeout: 18000 });
        await expect(lead.locator(".stats")).toContainText("9 tries left");
        await expect(lead.locator(".invite span")).toHaveText("2/4");
        if (++interruptions % 3 === 0) {
          await peer.reload();
          await peer.locator(".first-look").waitFor();
          await expect(peer.locator(".history span")).toContainText("Fox");
          await expect(lead.locator(".invite span")).toHaveText("2/4");
        }
        const ageMs = Date.now() - t;
        stamp("room synchronized after interruption", { interruptions, ageMs });
        if (Date.now() >= until) break;
        await wait(Math.min(interval, until - Date.now()));
      }
      await repair(lead, "database");
      await expect(peer.locator(".brief")).toContainText("source is fixed");
      await repair(peer, "cache");
      await expect(lead.locator(".win")).toBeVisible({ timeout: 18000 });
      await expect(lead.locator(".score")).toContainText("1 mistake");
      await lead.reload();
      await expect(lead.locator(".win")).toBeVisible({ timeout: 18000 });
      await press(lead, "Trace");
      await expect(lead.getByRole("dialog")).toContainText("Convex HTTP");
      await expect(lead.getByRole("dialog")).toContainText("B-417 queued");
      stamp("both players recovered the order after the hold", {
        ageMs: Date.now() - t,
        interruptions,
      });
    }
    try {
      stamp("start", { minutes });
      await Promise.all([
        exercisePractice(),
        minutes >= 5 ? verifyDeadline() : Promise.resolve(),
      ]);
      assert.deepEqual(pageErrors, []);
      stamp("passed", { pageErrors: pageErrors.length });
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
