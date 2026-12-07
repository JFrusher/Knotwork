import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("answers the token as plain text, and 404 when it is not set", async () => {
  vi.stubEnv("OPENAI_APPS_CHALLENGE", "abc123");
  let response = (await import("./route")).GET();
  expect(response.status).toBe(200);
  expect(await response.text()).toBe("abc123");
  vi.resetModules();
  vi.stubEnv("OPENAI_APPS_CHALLENGE", "");
  response = (await import("./route")).GET();
  expect(response.status).toBe(404);
});
