// Build once with public address shapes. No cloud is contacted. Chrome cannot
// resolve hosts, all page requests are intercepted and the only WebSocket
// this process opens is to the local Convex development server.
import assert from "node:assert/strict";
import { mkdtemp, rm, readdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "vite";
import { chromium, expect, type Locator, type Page } from "@playwright/test";
import jsQR from "jsqr";

const site = "https://blackout-rehearsal-123.convex.site";
const api = "https://blackout-rehearsal-123.convex.cloud";
const socketOrigin = api.replace("https:", "wss:");
const work = await mkdtemp(join(tmpdir(), "blackout-rehearsal-"));
const errors: string[] = [];
const open = new Set<WebSocket>();
let connections = 0;
const press = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).click();
async function scan(loc: Locator) {
  await expect(loc).toBeVisible();
  // Decode the pixels the player sees, at their original CSS size.
  const png = await loc.screenshot({ scale: "css" });
  const pixels = await loc.page().evaluate(async (data) => {
    const image = new Image();
    image.src = "data:image/png;base64," + data;
    await image.decode();
    const canvas = document.createElement("canvas");
    const w = (canvas.width = image.width);
    const h = (canvas.height = image.height);
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    return { w, h, data: Array.from(ctx.getImageData(0, 0, w, h).data) };
  }, png.toString("base64"));
  const link = jsQR(
    Uint8ClampedArray.from(pixels.data),
    pixels.w,
    pixels.h,
  )?.data;
  assert.ok(link, "QR did not scan at " + pixels.w + " by " + pixels.h);
  assert.ok(link.startsWith(site + "/#") && !link.includes("private"));
  console.log(
    "Decoded",
    pixels.w + "px",
    link.split("#")[1].split("/")[0],
    "link",
  );
  return link;
}

async function rehearsal() {
  const version = await fetch("http://127.0.0.1:3210/version", {
    signal: AbortSignal.timeout(3000),
    redirect: "error",
  }).catch(() => null);
  assert.ok(version?.ok, "Start the local Convex backend first.");
  process.env.VITE_CONVEX_URL = api;
  // Even a mismatched site URL in a developer's .env.local must not override
  // the backend that supplied the player’s test order.
  process.env.VITE_CONVEX_SITE_URL = "http://127.0.0.1:3211";
  await build({ logLevel: "error", build: { outDir: work } });
  const publicFiles = new Set(
    (await readdir(work, { recursive: true })).map((k) =>
      k.replaceAll("\\", "/"),
    ),
  );
  const browser = await chromium.launch({
    channel: process.env.CI ? undefined : "chrome",
    args: [
      "--host-resolver-rules=MAP * ~NOTFOUND",
      "--disable-background-networking",
    ],
  });
  async function screen(width: number, height: number) {
    const p = await browser.newPage({
      viewport: { width, height },
      serviceWorkers: "block",
      reducedMotion: "reduce",
      hasTouch: width < 600,
    });
    p.setDefaultTimeout(10000);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.context().route("**/*", async (route) => {
      const uri = new URL(route.request().url());
      const file = uri.pathname.slice(1) || "index.html";
      if (uri.origin === site && publicFiles.has(file)) {
        await route.fulfill({ path: join(work, file) });
        return;
      }
      errors.push("Unexpected request to " + uri.origin);
      await route.abort();
    });
    await p.context().routeWebSocket(/.*/, (socket) => {
      const uri = new URL(socket.url());
      if (
        uri.origin !== socketOrigin ||
        !/^\/api\/[a-zA-Z0-9.-]+\/sync$/.test(uri.pathname)
      ) {
        errors.push("Unexpected WebSocket origin");
        void socket.close();
        return;
      }
      const local = new WebSocket("ws://127.0.0.1:3210" + uri.pathname);
      open.add(local);
      connections++;
      const queue: (string | Buffer)[] = [];
      socket.onMessage((data) => {
        if (local.readyState === WebSocket.OPEN) local.send(data);
        else if (local.readyState === WebSocket.CONNECTING) queue.push(data);
      });
      socket.onClose(() => local.close());
      local.onopen = () => {
        for (const item of queue.splice(0)) local.send(item);
      };
      local.onmessage = ({ data }) => socket.send(data);
      local.onerror = () => errors.push("Local sync failed");
      local.onclose = () => {
        open.delete(local);
        void socket.close().catch(() => {});
      };
    });
    return p;
  }
  try {
    const [author, board, host, peer, audience] = await Promise.all([
      screen(1366, 768),
      screen(1280, 720),
      screen(390, 844),
      screen(360, 800),
      screen(820, 1180),
    ]);
    await author.goto(site + "/?from=private");
    await press(author, "All modes");
    await expect(author.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      site + "/blackout-card.jpg",
    );
    await expect(author.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      site + "/",
    );
    await press(author, "Break the city");
    await author.locator("[data-switch=database]").click();
    await press(author, "Create challenge");
    await press(author, "Show QR code");
    const challenge = await scan(author.locator(".invite-qr svg"));
    assert.match(challenge, /#board\/[a-z0-9]+$/);
    const wall = await author.locator(".wall-link").getAttribute("href");
    assert.equal(wall, challenge.replace("#board/", "#wall/"));
    await board.goto(wall!);
    for (const [width, height] of [
      [1280, 720],
      [1024, 768],
      [1920, 1080],
      [820, 768],
      [1366, 768],
    ]) {
      await board.setViewportSize({ width, height });
      assert.equal(
        await scan(board.locator(".wall-join svg[role=img]")),
        challenge,
      );
      assert.equal(
        await board.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
    }
    await host.goto(challenge);
    await press(host, "Play together");
    await expect(host.locator(".assembly")).toBeVisible();
    await press(host, "Show QR code");
    const room = await scan(host.locator(".invite-qr svg"));
    assert.equal(room, host.url());
    await peer.goto(room);
    await press(peer, "I’m ready");
    await press(host, "Watch only");
    await press(host, "Show QR code");
    const watching = await scan(host.locator(".invite-qr svg"));
    assert.match(watching, /#watch\/[a-z0-9]+$/);
    assert(!watching.includes(room.split("/").at(-1)!));
    await audience.goto(watching);
    await expect(audience.locator(".assembly")).toContainText(
      "Waiting for the host",
    );
    await expect(audience.locator(".occupied")).toHaveCount(2);
    await expect(board.locator(".race-runs")).toContainText(
      "Waiting for the first crew",
    );
    await press(host, "Start together");
    await expect(board.locator(".lane-progress")).toBeVisible();
    await peer.locator(".trace-row").click();
    const proof = peer.getByRole("link", { name: "Run this test again" });
    await expect(proof).toHaveAttribute("href", site + "/trial/birch");
    await press(peer, "Close dialog");
    await peer.locator("[data-node=database]").click();
    await press(peer, "Read from primary");
    await expect(board.locator(".lane-name small")).toHaveText("Test 2");
    await host.locator("[data-node=cache]").click();
    await press(host, "Refresh cache");
    await expect(audience.locator(".win")).toBeVisible();
    await expect(author.locator(".standings li")).toContainText("2 players");
    await expect(board.locator(".race-wins li")).toHaveCount(1);
    // A guide code opens a decision in private. Only the separate crew
    // code should reserve a seat in the unranked exercise.
    await host.goto(site + "/echo.html?source=private");
    await expect(host.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      site + "/film/card.jpg",
    );
    await expect(host.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      site + "/echo.html",
    );
    await expect(host.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      site + "/echo.html",
    );
    await host.getByRole("link", { name: "Play Echo’s mistake" }).click();
    await expect(host).toHaveURL(site + "/#demo/north?step=2");
    await press(host, "Share this step");
    await press(host, "Show QR code");
    const guide = await scan(host.locator(".invite-qr svg"));
    assert.equal(guide, site + "/#demo/north?step=2");
    await peer.goto(guide);
    await expect(peer.locator(".lesson-note")).toContainText("cost 30 seconds");
    await press(host, "Open crew room");
    await expect(host.locator(".assembly")).toContainText("Echo · Step 3");
    await expect(host.locator(".occupied")).toHaveCount(1);
    await press(host, "Show QR code");
    const drill = await scan(host.locator(".invite-qr svg"));
    assert.match(drill, /\/#room\/[a-z0-9]+$/);
    assert(!drill.includes("private"));
    assert.notEqual(drill, room);
    await peer.goto(drill);
    await press(peer, "I’m ready");
    await press(host, "Start together");
    await expect(peer.locator(".brief")).toContainText("took over at test 2");
    for (const [p, id] of [
      [peer, "database"],
      [host, "cache"],
      [peer, "workers"],
    ] as const) {
      await p.locator("[data-node=" + id + "]").click();
      await p.locator(".repair").click();
      await expect(p.locator(".reading")).toHaveCount(0);
      if (id === "database")
        await expect(host.locator(".brief")).toContainText("source is fixed");
      if (id === "cache")
        await expect(peer.locator(".trace-row")).toContainText("/orders");
    }
    for (const p of [host, peer])
      await expect(p.locator(".win")).toContainText("one fewer repair");
    await expect(board.locator(".race-wins li")).toHaveCount(1);
    // One QR on the big screen must create independent crews. The ready
    // room code is the only one of these links that can join a teammate.
    await author.goto(site + "/?from=private");
    await press(author, "All modes");
    await press(author, "Break the city");
    await author.locator("[data-switch=gateway]").click();
    await author
      .getByRole("checkbox", { name: /Start crews together/ })
      .check();
    await press(author, "Create group race");
    await press(author, "Show QR code");
    const race = await scan(author.locator(".invite-qr svg"));
    assert.match(race, /\/#board\/[a-z0-9]+$/);
    assert(!race.includes("private"));
    const projected = await author.locator(".wall-link").getAttribute("href");
    assert.equal(projected, race.replace("#board/", "#wall/"));
    await board.goto(projected!);
    const entry = await scan(board.locator(".wall-join svg[role=img]"));
    assert.equal(entry, race);
    for (const [i, phone] of [host, peer].entries()) {
      await phone.goto(entry);
      await press(phone, "Enter race");
      await expect(phone.locator(".crew-mode")).toContainText(
        "Crew " + (i + 1),
      );
      await expect(phone.locator(".group-start button")).toHaveCount(0);
    }
    await press(host, "Show QR code");
    const crewLink = await scan(host.locator(".invite-qr svg"));
    assert.notEqual(crewLink, race);
    assert.match(crewLink, /\/#room\/[a-z0-9]+$/);
    await audience.goto(crewLink);
    await expect(audience.locator(".crew-mode")).toContainText("Crew 1");
    await press(audience, "I’m ready");
    await expect(board.locator(".crew-slots .entered")).toHaveCount(2);
    await press(author, "Start 5s countdown");
    await expect(board.locator(".group-clock b")).toHaveText(/^[1-5]$/);
    await expect(board.locator(".lane-progress")).toHaveCount(2, {
      timeout: 12000,
    });
    for (const phone of [audience, peer]) {
      await phone.locator("[data-node=gateway]").click();
      await phone.locator(".repair").click();
      await expect(phone.locator(".win")).toBeVisible();
    }
    await expect(host.locator(".win")).toBeVisible();
    await expect(board.locator(".race-wins li")).toHaveCount(2);
    await expect(author.locator(".standings")).toContainText("2 players");
    // Rehearse the same pair of phones in an anonymous audience. The
    // visible QR must open the vote even when the projector is a phone.
    await board.goto(site + "/?from=private#host");
    await press(board, "60 sec");
    await press(board, "Create vote room");
    const qr = board.getByRole("img", { name: "Join vote QR code" });
    const vote = await scan(qr);
    const code = (await board.locator(".vote-code").textContent())!;
    assert.equal(vote, site + "/#vote/" + code);
    for (const [width, height] of [
      [1024, 768],
      [390, 844],
      [320, 568],
      [568, 320],
      [1366, 768],
    ]) {
      await board.setViewportSize({ width, height });
      await board.evaluate(() => window.scrollTo(0, 0));
      await expect(board.locator(".lobby-start .primary")).toBeInViewport({
        ratio: 0.99,
      });
      assert.equal(await scan(qr), vote);
    }
    await Promise.all([host.goto(vote), peer.goto(vote)]);
    await expect(board.locator(".lobby-start")).toContainText(
      "2 voters joined",
    );
    await press(board, "Start voting");
    const liveCode = board.getByRole("img", { name: "Live voting QR code" });
    assert.equal(await scan(liveCode), vote);
    for (const [phone, pick] of [
      [host, 0],
      [peer, 1],
    ] as const)
      await phone.locator("button.call-choice").nth(pick).click();
    await expect(board.locator(".vote-meter")).toContainText("2 / 2 voted");
    await expect(board.locator(".vote-lights i.voted")).toHaveCount(2);
    await board.locator("button.vote-room-code").click();
    assert.equal(await scan(qr), vote);
    await press(board, "Close dialog");
    await press(board, "Show clue");
    for (const phone of [host, peer]) {
      await expect(phone.locator(".call-clue")).toBeVisible();
      await phone.keyboard.press("b");
    }
    await expect(board.locator(".vote-meter")).toContainText("2 / 2 voted");
    // Use the keyboard for the second host action. This automated pair of
    // ballots can arrive faster than the touch double-tap guard.
    await board.getByRole("button", { name: "Test both fixes" }).press("Enter");
    await expect(board.locator(".vote-bar").last()).toHaveAttribute(
      "aria-label",
      /A received 0. B received 2/,
    );
    await press(board, "Blackout, back to menu");
    await press(board, "Close and clear votes");
    await expect(peer.locator(".call-headline")).toHaveText("Room closed.");
    assert.ok(connections >= 5);
    assert.deepEqual(errors, []);
    console.log(
      "Rehearsal passed. The creator, players, audience and projector used local Convex for a challenge, a guided handoff, a two-crew group race and a shared vote.",
    );
  } finally {
    await browser.close();
    for (const socket of open) socket.close();
  }
}
try {
  await rehearsal();
} finally {
  await rm(work, { recursive: true, force: true });
}
