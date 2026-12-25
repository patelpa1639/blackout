import { expect, test } from "@playwright/test";
import { existsSync, statSync } from "node:fs";
import { movies } from "../hosting/film";

for (const movie of movies.filter((p) => existsSync("public" + p))) {
  test(
    "a gallery player can seek directly in " + movie,
    async ({ baseURL, page, request }) => {
      const url = new URL(movie, baseURL).href;
      const size = statSync("public" + movie).size;
      const probe = await request.get(url, { headers: { Range: "bytes=0-1" } });
      expect(probe.status()).toBe(206);
      expect(probe.headers()["content-range"]).toBe("bytes 0-1/" + size);
      expect(probe.headers()["access-control-allow-origin"]).toBe("*");
      expect(await probe.body()).toHaveLength(2);

      // Keep the embed independent of the app and its blob preloader.
      await page.setContent(
        '<video muted playsinline crossorigin="anonymous"></video>',
      );
      const player = page.locator("video");
      const codec = await player.evaluate((el: HTMLVideoElement) =>
        el.canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"'),
      );
      if (!codec) {
        test
          .info()
          .annotations.push({
            type: "codec",
            description: "Probe only. This browser has no H.264/AAC decoder.",
          });
        return;
      }
      await player.evaluate((el: HTMLVideoElement, src) => {
        el.muted = true;
        el.src = src;
        el.load();
      }, url);
      await expect
        .poll(() => player.evaluate((el: HTMLVideoElement) => el.videoWidth))
        .toBeGreaterThan(0);
      const duration = await player.evaluate(
        (el: HTMLVideoElement) => el.duration,
      );
      expect(duration).toBeGreaterThan(5);
      for (const to of [duration - 1, duration / 3, 0.1]) {
        await player.evaluate((el: HTMLVideoElement, t) => {
          el.currentTime = t;
        }, to);
        await expect
          .poll(() =>
            player.evaluate(
              (el: HTMLVideoElement, t) =>
                !el.seeking &&
                el.readyState >= 2 &&
                Math.abs(el.currentTime - t) < 0.15,
              to,
            ),
          )
          .toBe(true);
      }
      await player.evaluate((el: HTMLVideoElement) => el.play());
      await expect
        .poll(() => player.evaluate((el: HTMLVideoElement) => el.currentTime))
        .toBeGreaterThan(0.22);
    },
  );
}
