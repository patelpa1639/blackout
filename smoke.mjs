import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage(),
    other = await browser.newPage({ viewport: { width: 375, height: 812 } });
  for (const p of [page, other]) {
    p.setDefaultTimeout(5000);
    p.on("pageerror", console.error);
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text());
    });
  }
  await page.goto("http://127.0.0.1:5173/");
  await page.locator(".primary").click();
  await page.waitForSelector("#choices");
  await other.goto(page.url());
  await other.waitForSelector("#choices");
  for (const p of [page, other]) {
    const rects = await p
      .locator("#pins button")
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    for (const [i, r] of rects.entries())
      for (const b of rects.slice(i + 1))
        assert(
          r.right <= b.left ||
            b.right <= r.left ||
            r.bottom <= b.top ||
            b.bottom <= r.top,
          JSON.stringify([r, b]),
        );
  }
  await other.getByText("● Payments").click();
  await other.getByText(/Errors began/).waitFor();
  await page.getByText("Restart workers").click();
  await other.getByText(/No improvement/).waitFor();
  await other.getByText("Roll back payments").click();
  await page.getByText("City back online").waitFor();
  for (const action of ["Restart workers", "Purge catalog cache"]) {
    await page.locator("#next").click();
    await page.waitForSelector("#choices");
    await page.getByText(action).click();
    await page.getByText("City back online").waitFor();
  }
  console.log("All drills and two-client sync passed");
} finally {
  await browser.close();
}
