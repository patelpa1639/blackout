import { test, expect, type Page } from "@playwright/test";

const press = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).click();
async function move(p: Page, id: string) {
  await p.locator("[data-node=" + id + "]").click();
  await p.locator(".repair").click();
  await expect(p.locator(".reading")).toHaveCount(0);
}

test("the first and a later miss each open practice before the repair and preserve the original score", async ({
  page,
}) => {
  await page.goto("./#play/replica");
  await press(page, "Start incident");
  for (const node of ["cache", "database", "workers", "cache"])
    await move(page, node);
  await expect(page.locator(".score")).toContainText("2 misses");
  const original = page.url();
  const saved = await page.locator(".score").innerText();
  await press(page, "Incident report");
  await expect(page.locator(".retry-row")).toContainText("Retry from test 1");
  await page.locator(".test-log summary").click();
  await expect(page.locator(".test-log")).toContainText(
    "no connections to release",
  );
  await expect(page.locator(".retry-miss")).toHaveCount(2);
  await press(page, "Retry from test 3");
  await expect(page.locator(".brief")).toContainText("Rewound to test 3");
  await expect(page.locator(".stats")).toContainText("10 tries");
  await page.reload();
  await move(page, "cache");
  await expect(page.locator(".outcome")).toContainText("one fewer repair");
  await press(page, "Compare repairs");
  await expect(page.locator(".route-steps").first()).toContainText(
    "no connections to release",
  );
  await expect(page.locator(".review-move")).toHaveCount(0);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Previous results" })
    .click();
  await expect(page).toHaveURL(original);
  await expect(page.locator(".score")).toHaveText(saved, {
    useInnerText: true,
  });
  await press(page, "Incident report");
  await press(page, "Retry from test 1");
  await expect(page.locator(".brief")).toContainText("Rewound to test 1");
  await move(page, "database");
  await move(page, "cache");
  await expect(page.locator(".outcome")).toContainText("2 fewer repairs");
  await press(page, "Incident report");
  await expect(page.locator(".retry-miss")).toHaveCount(0);
  await press(page, "Close dialog");
  await press(page, "Previous results");
  await expect(page.locator(".score")).toHaveText(saved, {
    useInnerText: true,
  });
  await press(page, "Replay");
  await press(page, "Next event");
  await press(page, "Next event");
  await expect(page.locator(".frame")).toContainText(
    "The source still showed zero.",
  );
});

test("a comparison opens Echo’s exact repair even after a guide handoff with earlier inspections", async ({
  page,
  context,
}) => {
  await page.goto("./?ref=private#demo/north?step=2");
  await press(page, "Take over here");
  for (const id of ["database", "cache", "workers"]) await move(page, id);
  await press(page, "Compare repairs");
  const box = page.getByRole("dialog");
  await expect(box).toContainText("entrance was already open");
  const links = box.locator(".review-move");
  await expect(links).toHaveCount(4);
  for (const [i, step] of [4, 6, 8, 11].entries())
    await expect(links.nth(i)).toHaveAttribute(
      "href",
      page.url().split(/[?#]/)[0] + "#demo/north?step=" + step,
    );
  await expect(
    box.locator(".route-steps").last().getByRole("link"),
  ).toHaveCount(0);
  const [guide] = await Promise.all([
    context.waitForEvent("page"),
    links.nth(2).click(),
  ]);
  try {
    await expect(guide).toHaveURL(/#demo\/north\?step=8$/);
    expect(guide.url()).not.toContain("private");
    await expect(guide.locator(".lesson-note h2")).toHaveText("Switch route");
    await expect(guide.locator(".lesson-note")).toContainText("30 seconds");
    await expect(
      guide.getByRole("button", { name: "Play", exact: true }),
    ).toBeVisible();
    await press(guide, "Recorded Echo");
    await expect(guide.locator(".decision")).toContainText("Decision 8 of 11");
  } finally {
    await guide.close();
  }
  await expect(box).toContainText("one fewer repair");
});
