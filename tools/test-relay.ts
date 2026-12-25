// Keep one four-person practice incident and its read-only feed open across
// three engines. Run against either staged loopback or an isolated local QA copy.
import {
  chromium,
  webkit,
  firefox,
  expect,
  type Browser,
  type Page,
} from "@playwright/test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { callsigns, districts, type District } from "../game/catalog";

const minutes = Number(process.argv[2] ?? 0.25);
const port = process.argv[3] ?? "3211";
assert(Number.isFinite(minutes) && minutes >= 0.1 && minutes <= 360);
assert(port === "3211" || port === "4175");
const url = "http://127.0.0.1:" + port + "/";
const websocketPort = port === "3211" ? "3210" : "3410";
const errors: string[] = [];
const browsers: Browser[] = [];
const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
const inspect = (page: Page, node: District) =>
  page.locator("[data-node=" + node + "]").click();
const started = Date.now();
function stamp(event: string, info: Record<string, string | number> = {}) {
  console.log(
    JSON.stringify({
      utc: new Date().toISOString(),
      seconds: +((Date.now() - started) / 1000).toFixed(1),
      event,
      ...info,
    }),
  );
}
async function screen(browser: Browser, width: number, height: number) {
  const page = await browser.newPage({
    viewport: { width, height },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(14000);
  page.on("pageerror", (e) =>
    errors.push(e.name + ": " + e.message.slice(0, 80)),
  );
  await page.addInitScript(() => {
    try {
      localStorage.setItem("blackout:v2:display", "flat");
    } catch {
      /* No storage on about:blank. */
    }
  });
  await page.route("**/*", (route) => {
    const request = new URL(route.request().url());
    if (
      request.origin === new URL(url).origin ||
      request.protocol === "blob:" ||
      request.protocol === "data:"
    )
      return route.continue();
    errors.push("Unexpected HTTP origin");
    return route.abort();
  });
  await page.routeWebSocket(/.*/, (socket) => {
    const destination = new URL(socket.url());
    if (
      destination.hostname !== "127.0.0.1" ||
      destination.port !== websocketPort
    ) {
      errors.push("Unexpected sync origin");
      void socket.close();
      return;
    }
    socket.connectToServer();
  });
  return page;
}
try {
  const chrome = await chromium.launch({
    channel: process.env.CI ? undefined : "chrome",
  });
  browsers.push(chrome);
  const safari = await webkit.launch();
  browsers.push(safari);
  const gecko = await firefox.launch();
  browsers.push(gecko);
  const [lead, fox, lynx, owl, viewer] = await Promise.all([
    screen(chrome, 1366, 768),
    screen(safari, 390, 844),
    screen(gecko, 1024, 768),
    screen(chrome, 640, 360),
    screen(safari, 820, 1024),
  ]);
  const crew = [lead, fox, lynx, owl];
  const screens = [...crew, viewer];
  await lead.goto(url);
  await press(lead, "Play together");
  await press(lead, "Practice");
  await lead.locator(".mission-row").last().click();
  await lead.locator(".assembly").waitFor();
  const room = lead.url();
  assert.match(room, /#room\/[a-z0-9]+$/);
  await press(lead, "Watch only");
  const watch = (await lead
    .getByRole("link", { name: "Watch in a new tab" })
    .getAttribute("href"))!;
  assert.match(watch, /#watch\/[a-z0-9]+$/);
  await viewer.goto(watch);
  await expect(viewer.locator(".occupied")).toHaveCount(1);
  for (const [i, page] of crew.entries()) {
    if (!i) continue;
    await page.goto(room);
    await expect(page.locator(".assembly")).toContainText(
      callsigns[i] + " (you)",
    );
    await press(page, "I’m ready");
  }
  await expect(lead.locator(".occupied")).toHaveCount(4);
  await viewer.reload();
  await expect(viewer.locator(".occupied")).toHaveCount(4);
  await expect(viewer.locator(".crew-links")).toHaveCount(0);
  await press(lead, "Start together");

  async function synchronized(path: string) {
    await Promise.all(
      screens.map(async (p) => {
        await expect(p.locator(".trace-row b")).toContainText(path, {
          timeout: 12000,
        });
        if (p === viewer) {
          await expect(p.locator(".repair, .quick-signals")).toHaveCount(0);
          await expect(p.locator(".brief")).toContainText("Watching");
        } else await expect(p.locator(".invite span")).toHaveText("4/4");
      }),
    );
  }
  async function fix(p: Page, node: District) {
    await inspect(p, node);
    await press(p, districts[node].action);
    await expect(p.locator(".reading")).toHaveCount(0, { timeout: 12000 });
  }
  await synchronized("503 · /store");
  await fix(fox, "cache");
  await Promise.all(
    screens.map((p) =>
      expect(p.locator(".stats")).toContainText("9 tries left"),
    ),
  );
  const origin = Date.now();
  stamp("four responders and a spectator share one practice incident", {
    minutes,
  });
  const cycles = Math.max(6, Math.ceil(minutes / 9));
  const nodes: District[] = [
    "gateway",
    "database",
    "payments",
    "workers",
    "cache",
  ];
  let path = "503 · /store";
  for (let i = 0; i < cycles; i++) {
    const actor = i % crew.length;
    const node = nodes[i % nodes.length];
    const active = crew[actor],
      peer = crew[(actor + 1) % crew.length];
    const signal = i % 2 ? "Check" : "Hold";
    await inspect(active, node);
    await press(active, signal);
    const call = callsigns[actor] + " · " + signal + " " + districts[node].name;
    await expect(peer.locator(".crew-calls")).toContainText(call);
    await expect(viewer.locator(".reading h2")).toHaveText(
      districts[node].name,
    );
    await expect(viewer.locator(".following")).toContainText(callsigns[actor]);
    // Leave the other screens idle, then cold-open the spectator link or
    // restore one member in the same tab. Signals must outlive the reload.
    const wake = i % 3 ? active : viewer;
    if (wake === viewer) await viewer.goto("about:blank");
    const delay =
      origin + Math.round((minutes * 60_000 * (i + 1)) / cycles) - Date.now();
    if (delay > 0) await wait(delay);
    if (wake === viewer) await viewer.goto(watch);
    else await active.reload();
    await synchronized(path);
    await expect(wake.locator("[data-node=" + node + "] small")).toContainText(
      callsigns[actor] + " · " + signal,
    );
    if (wake !== viewer)
      await expect(wake.locator(".history span")).toHaveText(callsigns[actor]);
    if (i + 1 === Math.floor(cycles / 3)) {
      await fix(lynx, "gateway");
      path = "500 · /payments";
      await synchronized(path);
      await expect(viewer.locator(".pin small")).toHaveCount(0);
    }
    if (i + 1 === Math.floor((2 * cycles) / 3)) {
      await fix(owl, "payments");
      path = "503 · /orders";
      await synchronized(path);
      await expect(viewer.locator(".pin small")).toHaveCount(0);
    }
    stamp("all screens agree after reconnect", {
      cycle: i + 1,
      role: wake === viewer ? "watch" : callsigns[actor],
      path,
    });
  }
  await fix(lead, "workers");
  await Promise.all(
    screens.map(async (p) => {
      await expect(p.locator(".win")).toBeVisible({ timeout: 16000 });
      await expect(p.locator(".score")).toContainText("1 mistake");
      await press(p, "Trace");
      await expect(p.getByRole("dialog")).toContainText("Convex HTTP");
      await expect(p.getByRole("dialog")).toContainText("B-417 queued");
      await expect(p.locator(".issue-groups summary")).toContainText("3");
    }),
  );
  assert.deepEqual(errors, []);
  stamp("passed", {
    durationMs: Date.now() - origin,
    screens: screens.length,
    reconnects: cycles,
    pageErrors: errors.length,
  });
} finally {
  await Promise.allSettled(browsers.map((b) => b.close()));
}
