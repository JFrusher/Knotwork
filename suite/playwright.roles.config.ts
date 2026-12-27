import { defineConfig } from "@playwright/test";

/**
 * What couples, planners, venues and suppliers can do together, against a real
 * database: `npm run e2e:roles -w suite`, with Docker running. Each test makes
 * its own people and weddings, so they share one database without meeting.
 */
export default defineConfig({
  testDir: "e2e-roles",
  fullyParallel: true,
  workers: 4,
  timeout: 90_000,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: "http://localhost:3200", viewport: { width: 1440, height: 900 }, browserName: "chromium" },
  webServer: {
    command: "node roles/serve.mjs",
    url: "http://localhost:3200",
    reuseExistingServer: !process.env.CI,
    timeout: 600_000,
    // SIGTERM, not a kill, so the database is stopped too.
    gracefulShutdown: { signal: "SIGTERM", timeout: 60_000 },
  },
});
