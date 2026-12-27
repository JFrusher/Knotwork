// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { captchaToken } from "./captcha";

type Options = Record<string, (value?: string) => void>;
const remove = vi.fn();
let answer: (options: Options) => void;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key");
  window.turnstile = { render: (_, options) => (queueMicrotask(() => answer(options as Options)), "widget"), remove };
});

afterEach(() => {
  vi.unstubAllEnvs();
  document.head.innerHTML = "";
});

test("no site key: no token, and nothing loaded from Cloudflare", async () => {
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
  expect(await captchaToken()).toBeUndefined();
  expect(document.head.querySelector("script")).toBeNull();
});

// The script tag cannot load in jsdom: fire its events by hand.
const script = () => document.head.querySelector("script")!;

test("a script that does not load says so, and the next try asks again", async () => {
  const first = captchaToken();
  script().onerror!(new Event("error"));
  await expect(first).rejects.toThrow(/did not load/);
  expect(script()).toBeNull();

  answer = (options) => options.callback!("a-token");
  const second = captchaToken();
  script().onload!(new Event("load"));
  expect(await second).toBe("a-token");
  expect(remove).toHaveBeenCalledWith("widget");
  expect(document.body.children).toHaveLength(0);
});

test("a quiet call gives up rather than ask for a tap", async () => {
  answer = (options) => options["before-interactive-callback"]!();
  // The script is already loaded, from the test above.
  expect(await captchaToken({ quiet: true })).toBeNull();
  expect(document.body.children).toHaveLength(0);
});

test("a refused check throws and leaves nothing on the page", async () => {
  answer = (options) => options["error-callback"]!("300030");
  await expect(captchaToken()).rejects.toThrow(/did not pass/);
  expect(document.body.children).toHaveLength(0);
});
