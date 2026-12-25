import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import jsQR from "jsqr";

const fake = "https://port-meridian.test";

// Mirror only the local static build to a reserved, intercepted origin.
// No request (including the room identifier) should leave the process.
async function mirror(page: Page, baseURL: string | undefined, origin = fake) {
  if (!baseURL) throw Error("Expected the local staged test URL.");
  const outside: string[] = [];
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "blob:" || url.protocol === "data:")
      return route.continue();
    if (url.origin !== origin) {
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
  return outside;
}
test("an external-style invitation scans to the exact playable address with no tracking fields", async ({
  page,
  baseURL,
}) => {
  const outside = await mirror(page, baseURL);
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

test("only the requested scorecard carries a code and it reopens the same public mistake", async ({
  page,
  baseURL,
}) => {
  const outside = await mirror(page, baseURL);
  const control = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto(fake + "/?ref=private#demo/north?step=2&tracking=private");
  await control("Take over here").click();
  for (const node of ["database", "cache", "workers"]) {
    await page.locator("[data-node=" + node + "]").click();
    await page.locator(".repair").click();
    await expect(page.locator(".reading")).toHaveCount(0);
  }
  await control("Incident report").click();
  await control("Scorecard").click();
  const checkbox = page.getByRole("checkbox", {
    name: "Add a playable QR code",
  });
  const image = page.locator(".scorecard img");
  await expect(checkbox).not.toBeChecked();
  await expect(image).toBeVisible();
  const first = await image.getAttribute("src");
  await checkbox.check();
  await expect(image).not.toHaveAttribute("src", first!);
  const pending = page.waitForEvent("download");
  await page.getByRole("link", { name: "Save scorecard" }).click();
  const file = await pending;
  const bytes = await readFile((await file.path())!);
  const pixels = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = "data:image/png;base64," + data;
    await img.decode();
    const canvas = document.createElement("canvas");
    // Read the exported file at 40 percent of its original size.
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0, 640, 360);
    return Array.from(ctx.getImageData(0, 0, 640, 360).data);
  }, bytes.toString("base64"));
  const link = jsQR(Uint8ClampedArray.from(pixels), 640, 360)?.data;
  expect(link).toBe(fake + "/#demo/north?step=2");
  await checkbox.uncheck();
  await expect(image).not.toHaveAttribute("alt", /Scan/);
  await page.goto(link!);
  await expect(page.locator(".lesson-note")).toContainText("cost 30 seconds");
  await expect(control("Play")).toBeVisible();
  expect(outside).toEqual([]);
});

test("an order card scans into a fresh copy, even in the tab that generated it", async ({
  page,
  baseURL,
}) => {
  // Use a longer hostname as a cloud deployment would. This fits more
  // cells into the printed square than the short links in the other tests.
  const site = "https://port-meridian-staging-17.test";
  const outside = await mirror(page, baseURL, site);
  const control = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto(site + "/?ref=private#call/lantern");
  for (const n of ["b", "a", "a"]) {
    await expect(page.locator(".call-stage")).toHaveAttribute(
      "data-phase",
      "first",
    );
    await page.keyboard.press(n === "a" ? "b" : "a");
    await expect(page.locator(".call-clue")).toBeVisible();
    await page.keyboard.press(n);
    await page.locator(".reveal-actions .primary").press("Enter");
  }
  await control("Share this order").click();
  const image = page.locator(".slip-art img");
  await expect(image).toHaveAttribute("alt", /I beat Echo/);
  const qr = page.getByRole("checkbox", { name: "Add a playable QR code" });
  await expect(qr).not.toBeChecked();
  async function scan(width = 540) {
    const height = width * 1.25;
    const promised = page.waitForEvent("download");
    await page.getByRole("link", { name: "Save scorecard" }).click();
    const bytes = await readFile((await (await promised).path())!);
    const pixels = await page.evaluate(
      async ({ value, width, height }) => {
        const img = new Image();
        img.src = "data:image/png;base64," + value;
        await img.decode();
        if (img.naturalWidth !== 1080 || img.naturalHeight !== 1350)
          throw Error("Wrong portrait dimensions.");
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0, width, height);
        return Array.from(ctx.getImageData(0, 0, width, height).data);
      },
      { value: bytes.toString("base64"), width, height },
    );
    return jsQR(Uint8ClampedArray.from(pixels), width, height)?.data;
  }
  expect(await scan()).toBeUndefined();
  await qr.check();
  await expect(image).toHaveAttribute("alt", /Scan/);
  const secretFree = await scan();
  expect(secretFree).toBe(site + "/#try/lantern");
  await control("Close dialog").click();
  await control("Play the flip side").click();
  for (const n of ["a", "b", "b"]) {
    await expect(page.locator(".call-stage")).toHaveAttribute(
      "data-phase",
      "first",
    );
    await page.keyboard.press("b");
    await expect(page.locator(".call-clue")).toBeVisible();
    await page.keyboard.press(n);
    await page.locator(".reveal-actions .primary").press("Enter");
  }
  await expect(page.locator(".final-pair")).toContainText("6/6");
  await control("Share results").click();
  await expect(image).toHaveAttribute(
    "alt",
    /Two orders.*I beat Echo.*Player 6 of 6/,
  );
  await qr.check();
  await expect(image).toHaveAttribute("alt", /Scan to start the first order/);
  for (const width of [540, 432, 360])
    expect(await scan(width), `Card width ${width}`).toBe(secretFree);
  await control("This order").click();
  await expect(qr).not.toBeChecked();
  await expect(image).toHaveAttribute("alt", /I tied Echo.*Player 3 of 3/);
  await qr.check();
  await expect(image).toHaveAttribute("alt", /Scan/);
  for (const width of [540, 432, 360])
    expect(await scan(width), `Card width ${width}`).toBe(
      site + "/#try/beacon",
    );
  await control("Close dialog").click();
  await page.goto(secretFree!);
  await expect(page.locator(".call-stage")).toHaveAttribute(
    "data-phase",
    "first",
  );
  await expect(page).toHaveURL(site + "/#call/lantern");
  await expect(
    page.locator(".call-choice.prior,.call-ticket,.call-clue,.call-score"),
  ).toHaveCount(0);
  await page.keyboard.press("a");
  await expect(page.locator(".call-clue")).toContainText("No charge posted");
  await page.reload();
  await expect(page.locator(".call-choice.prior")).toHaveAttribute(
    "data-fix",
    "0",
  );
  expect(outside).toEqual([]);
});
