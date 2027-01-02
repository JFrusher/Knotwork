import { afterEach, beforeEach, expect, test, vi } from "vitest";

/** A database whose explicitly committed transaction can be heard as complete before the second read is in. */
let early = false;
let aborts = false;
let commits = 0;
function fakeIndexedDB() {
  const transaction = () => {
    let committed = false;
    const done: Record<string, () => void> = {};
    const request = (result: () => unknown) => ({ get result() { return result(); } });
    queueMicrotask(() => (aborts ? done["onabort"]!() : done["oncomplete"]!()));
    return {
      error: null,
      commit: () => {
        commits++;
        committed = true;
      },
      set oncomplete(heard: () => void) { done["oncomplete"] = heard; },
      set onabort(heard: () => void) { done["onabort"] = heard; },
      objectStore: () => ({
        getAllKeys: () => request(() => ["a"]),
        getAll: () => request(() => {
          if (early || committed) throw new Error("The request has not finished.");
          return [{ at: 1 }];
        }),
        delete: () => {},
      }),
    };
  };
  return {
    open: () => {
      const opening: { result: unknown; onsuccess?: () => void } = { result: { transaction } };
      queueMicrotask(() => opening.onsuccess?.());
      return opening;
    },
  };
}

beforeEach(() => {
  early = aborts = false;
  commits = 0;
  vi.resetModules();
  vi.stubGlobal("indexedDB", fakeIndexedDB());
});
afterEach(() => vi.unstubAllGlobals());

test("reading the spares does not commit early, so both reads are in when it is done", async () => {
  const { readSpares } = await import("./spare");
  expect(await readSpares()).toEqual([["a", { at: 1 }]]);
});

test("spares that cannot be read fail the read, rather than leaving the wedding never opening", async () => {
  early = true;
  const { readSpares } = await import("./spare");
  await expect(readSpares()).rejects.toThrow("has not finished");
});

test("a transaction the browser stops without saying why still says what happened", async () => {
  aborts = true;
  const { dropSpares } = await import("./spare");
  await expect(dropSpares(["a"])).rejects.toMatchObject({ message: "the browser stopped the read or write" });
});

test("a write still commits at once, as a closing page cannot wait", async () => {
  const { dropSpares } = await import("./spare");
  await dropSpares(["a"]);
  expect(commits).toBe(1);
});
