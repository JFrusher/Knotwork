import { defineConfig } from "@playwright/test";

/** One check against the live site, run by release.yml after each release: `npm run e2e:live -w suite`. */
export default defineConfig({
  testDir: "e2e-live",
  timeout: 90_000,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: "https://knotwork.frusher.co.uk", browserName: "chromium" },
});
