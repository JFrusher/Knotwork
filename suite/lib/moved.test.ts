// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { liveHost, liveOrigin, NEW_ORIGIN, OLD_HOSTS } from "./moved";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("liveOrigin and liveHost return the new address when opened from an old host", () => {
  for (const host of OLD_HOSTS) {
    vi.stubGlobal("location", new URL(`https://${host}/seating`));
    expect(liveOrigin()).toBe(NEW_ORIGIN);
    expect(liveHost()).toBe("knotwork.frusher.co.uk");
  }
});

test("liveOrigin and liveHost keep the current address elsewhere", () => {
  vi.stubGlobal("location", new URL("https://my-wedding.example:8443/seating"));
  expect(liveOrigin()).toBe("https://my-wedding.example:8443");
  expect(liveHost()).toBe("my-wedding.example:8443");
});
