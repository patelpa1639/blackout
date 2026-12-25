import { expect, test, type Page } from "@playwright/test";

async function finishClip(page: Page, frames: number, captions: number) {
  const movie = page.locator("video");
  await expect(movie).toBeVisible();
  await expect
    .poll(() =>
      movie.evaluate((v: HTMLVideoElement) => Math.round(v.duration * 30)),
    )
    .toBe(frames);
  await expect
    .poll(() => movie.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0.1);
  await movie.evaluate((v: HTMLVideoElement) => {
    v.textTracks[0].mode = "hidden";
  });
  await expect
    .poll(() =>
      movie.evaluate((v: HTMLVideoElement) => v.textTracks[0].cues?.length),
    )
    .toBe(captions);
  await movie.evaluate((v: HTMLVideoElement) => {
    v.currentTime = v.duration - 0.25;
  });
  await expect(page.locator(".clip-end")).toBeVisible();
}

test("watching the mistake never fetches the solution or starts a game", async ({
  page,
}) => {
  const downloads: string[] = [];
  const game: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith(".mp4")) downloads.push(path);
    if (/\/code\/(index|three-|sentry-|convex-)|\/web\/main\.tsx/.test(path))
      game.push(path);
  });
  page.on("websocket", (ws) => {
    if (ws.url().endsWith("/sync")) game.push("Convex");
  });
  await page.goto("./echo.html?source=example#preview");
  const watch = page.getByRole("button", { name: /Watch 0:10/ });
  await expect(watch).toBeVisible();
  const supported = await page
    .locator("video")
    .evaluate((v: HTMLVideoElement) =>
      v.canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"'),
    );
  expect(downloads).toEqual([]);
  await watch.click();
  if (supported) {
    await finishClip(page, 290, 4);
    await expect(page.locator(".clip-status")).toHaveText("Your turn.");
    expect(downloads).toEqual(["/film/fault.mp4"]);
    await page.getByRole("button", { name: /Show the fix/ }).click();
    await finishClip(page, 526, 7);
    expect(downloads).toEqual(["/film/fault.mp4", "/film/answer.mp4"]);
    await page.getByRole("button", { name: "Replay mistake" }).click();
    await finishClip(page, 290, 4);
    expect(downloads).toHaveLength(2);
  } else {
    await expect(page.locator(".clip-error")).toBeVisible();
  }
  expect(game).toEqual([]);
  await page.getByRole("link", { name: "Play Echo’s mistake" }).click();
  await expect(page.locator(".lesson-note")).toContainText("30 seconds");
  expect(new URL(page.url()).search).toBe("");
  expect(new URL(page.url()).hash).toBe("#demo/north?step=2");
  await expect(
    page.getByRole("button", { name: "Play together" }),
  ).toBeVisible();
});

test("a missing clip does not block a takeover", async ({ page }) => {
  let requests = 0;
  await page.route("**/film/fault.mp4", async (route) => {
    requests++;
    await route.fulfill({ status: 503, body: "Unavailable" });
  });
  await page.goto("./#menu");
  await page.getByRole("button", { name: "Race Echo", exact: true }).click();
  const link = page.getByRole("link", { name: "Watch the 10-second mistake" });
  await page.context().setOffline(true);
  await expect(link).toHaveCount(0);
  await page.context().setOffline(false);
  await link.click();
  await page.getByRole("button", { name: /Watch 0:10/ }).click();
  const retry = page.getByRole("button", { name: "Try video again" });
  await expect(retry).toBeVisible();
  await retry.click();
  await expect.poll(() => requests).toBe(2);
  await expect(retry).toBeVisible();
  await page.getByText("Read transcript").click();
  await expect(page.locator(".clip-words>p")).toContainText("empty copy");
  await page.getByRole("link", { name: "Play Echo’s mistake" }).click();
  await page.getByRole("button", { name: "Take over here" }).click();
  await expect(page.locator(".brief")).toContainText("test 2");
});

test("a slow download shows its actual progress and still offers the playable order", async ({
  page,
}) => {
  // Pause after delivering a known portion of the actual film. The local
  // Convex server sends a chunked response with no Content-Length.
  await page.addInitScript(() => {
    const original = window.fetch.bind(window);
    window.fetch = async (...args) => {
      const response = await original(...args);
      if (!response.url.endsWith("/film/fault.mp4")) return response;
      const data = new Uint8Array(await response.arrayBuffer());
      const portion = Math.ceil(data.length / 4);
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(data.subarray(0, portion));
            window.addEventListener(
              "continue-clip",
              () => controller.enqueue(data.subarray(portion, portion * 3)),
              { once: true },
            );
            window.addEventListener(
              "interrupt-clip",
              () => controller.error(new Error("Connection lost")),
              { once: true },
            );
          },
        }),
        { headers: response.headers },
      );
    };
  });
  await page.goto("./echo.html");
  await page.getByRole("button", { name: /Watch 0:10/ }).click();
  const meter = page.getByRole("progressbar", { name: "Video download" });
  await expect(meter).toHaveJSProperty("value", 25);
  await expect(page.locator(".clip-wait")).toContainText("25%");
  await page.setViewportSize({ width: 568, height: 320 });
  await page.evaluate(() => window.dispatchEvent(new Event("continue-clip")));
  await expect(meter).toHaveJSProperty("value", 75);
  await expect(page.getByText("75%", { exact: true })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("interrupt-clip")));
  const retry = page.getByRole("button", { name: "Try video again" });
  await expect(retry).toBeFocused();
  await retry.click();
  await expect(meter).toHaveJSProperty("value", 25);
  await page.getByRole("link", { name: "Play Echo’s mistake" }).click();
  await expect(page.locator(".lesson-note")).toContainText("30 seconds");
});
