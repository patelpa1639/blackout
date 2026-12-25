import { expect, test } from "@playwright/test";
import jsQR from "jsqr";

// Mirror only the local static build to a reserved, intercepted origin.
// No request (including the room identifier) should leave the process.
test("an external-style invitation scans to the exact playable address with no tracking fields", async ({
  page,
  baseURL,
}) => {
  const fake = "https://port-meridian.test";
  const outside: string[] = [];
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== fake) {
      outside.push(url.origin);
      await route.abort();
      return;
    }
    const local = new URL(url.pathname, baseURL);
    const result = await page.request.get(local.href, {
      headers: { "Accept-Encoding": "identity" },
    });
    await route.fulfill({ response: result });
  });
  await page.goto(fake + "/?ref=preview#puzzle/willow");
  await page.getByRole("button", { name: "Share link", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Show QR code" }).click();
  const qr = dialog.getByRole("img", { name: "Blackout invitation QR code" });
  await expect(qr).toBeVisible();
  const pixels = await qr.evaluate(async (el) => {
    const image = new Image();
    const svg = new XMLSerializer().serializeToString(el);
    image.src = "data:image/svg+xml;charset=utf8," + encodeURIComponent(svg);
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0, 256, 256);
    return Array.from(ctx.getImageData(0, 0, 256, 256).data);
  });
  const link = jsQR(Uint8ClampedArray.from(pixels), 256, 256)?.data;
  expect(link).toBe(fake + "/#puzzle/willow");
  await page.goto(link!);
  await page
    .getByRole("button", { name: "Start challenge", exact: true })
    .click();
  await expect(page.locator(".pin.unknown")).toHaveCount(5);
  expect(outside).toEqual([]);
});
