import { defineConfig } from "@playwright/test";

const webBaseURL = process.env.POS_WEB_BASE_URL ?? "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/offline-pos.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: "list",
  use: {
    baseURL: webBaseURL,
    channel: "chrome",
    headless: true,
    viewport: { width: 1440, height: 900 },
  },
  projects: [{ name: "chrome" }],
});
