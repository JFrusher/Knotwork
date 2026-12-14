import { beforeEach, describe, expect, it, vi } from "vitest";

const KEY = "knotwork.overview";

/** A fresh module, so its in-memory copy starts from what storage holds now. */
async function load() {
  vi.resetModules();
  return import("./prefs");
}

describe("the overview's saved choices", () => {
  beforeEach(() => localStorage.clear());

  it("starts from the defaults when nothing is saved", async () => {
    const { currentPrefs } = await load();
    expect(currentPrefs()).toEqual({ accent: "gold", hidden: [], hideLeft: false });
  });

  it("keeps what is valid and drops what is not, rather than breaking the page", async () => {
    localStorage.setItem(KEY, JSON.stringify({ accent: "mauve", hidden: ["bar", 7], hideLeft: "yes" }));
    const { currentPrefs } = await load();
    expect(currentPrefs()).toEqual({ accent: "gold", hidden: ["bar"], hideLeft: false });
  });

  it("starts again from the defaults when the saved text is not JSON", async () => {
    localStorage.setItem(KEY, "{not json");
    const { currentPrefs } = await load();
    expect(currentPrefs().accent).toBe("gold");
  });

  it("reads again when another tab saves", async () => {
    const { currentPrefs, subscribeToPrefs } = await load();
    expect(currentPrefs().accent).toBe("gold");
    const stop = subscribeToPrefs(() => {});
    localStorage.setItem(KEY, JSON.stringify({ accent: "sage" }));
    window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
    expect(currentPrefs().accent).toBe("sage");
    stop();
  });
});
