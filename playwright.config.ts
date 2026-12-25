import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  testMatch: process.env.BLACKOUT_PORTABLE_ONLY
    ? ["**/*.portable.ts"]
    : process.env.BLACKOUT_TEST_URL
      ? ["**/*.spec.ts", "**/*.release.ts"]
      : ["**/*.spec.ts"],
  timeout: 45000,
  expect: { timeout: 8500 },
  reporter: "line",
  workers: 2,
  forbidOnly: true,
  use: {
    baseURL: process.env.BLACKOUT_TEST_URL ?? "http://127.0.0.1:5173/",
    viewport: { width: 1366, height: 820 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    reducedMotion: "reduce",
  },
  projects: [
    {
      name: "chrome",
      use: {
        browserName: "chromium",
        channel: process.env.CI ? undefined : "chrome",
      },
    },
    {
      name: "webkit",
      testIgnore: "**/access.spec.ts",
      use: {
        browserName: "webkit",
        viewport: { width: 390, height: 844 },
        hasTouch: true,
      },
    },
    {
      name: "firefox",
      testIgnore: "**/access.spec.ts",
      use: { browserName: "firefox", viewport: { width: 1100, height: 760 } },
    },
  ],
});
