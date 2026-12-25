import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
const source = await readFile("public/mark.svg", "utf8");
const browser = await chromium.launch({
  headless: true,
  channel: process.env.CI ? undefined : "chrome",
});
try {
  const page = await browser.newPage();
  for (const size of [180, 192, 512]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      "<style>*{margin:0}svg{display:block;width:100%}</style>" + source,
    );
    await page.screenshot({ path: "public/icon-" + size + ".png" });
  }
} finally {
  await browser.close();
}
