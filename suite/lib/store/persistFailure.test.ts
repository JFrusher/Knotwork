import { afterEach, beforeEach, expect, test, vi } from "vitest";

/**
 * A browser that refuses IndexedDB — Firefox in private browsing, Safari with
 * site data blocked — throws when `idb-keyval` opens the database, which it
 * does *synchronously*. So this `set` is deliberately not `async`: an async one
 * would return a rejected promise, which the store already handled. The bug was
 * the other case, where the throw never reaches a promise at all and escapes a
 * `setTimeout` callback as an uncaught exception, taking the on-screen message
 * with it.
 */
const refused = new Error("IndexedDB is unavailable");
const { set, reportProblem } = vi.hoisted(() => ({ set: vi.fn<() => Promise<void>>(), reportProblem: vi.fn() }));
vi.mock("@/lib/sentry/report", () => ({ reportError: vi.fn(), reportProblem }));
vi.mock("@/lib/store/device", () => ({
  device: undefined,
  saveSettled: async (key: string, mine: unknown, besides: string[], settle: (...seen: unknown[]) => unknown) => set(),
}));
vi.mock("idb-keyval", () => ({
  get: async () => undefined,
  set,
  del: async () => undefined,
  keys: async () => [],
}));

const { useKnotworkStore } = await import("./useKnotworkStore");
const { emptyKnotwork } = await import("@jfrusher/knotwork");

beforeEach(() => {
  set.mockReset().mockImplementation(() => {
    throw refused;
  });
  reportProblem.mockReset();
  vi.useFakeTimers();
  const doc = emptyKnotwork();
  useKnotworkStore.setState({
    status: "ready",
    error: null,
    saveError: null,
    savedAt: null,
    raw: doc as unknown as Record<string, unknown>,
    doc,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

test("a browser that refuses IndexedDB is reported, not thrown past", async () => {
  useKnotworkStore.getState().setSlice("event", { coupleNames: "Charis & Jacob" });

  // Would be an uncaught exception rather than a returning call if the write
  // were not guarded.
  await vi.advanceTimersByTimeAsync(1000);

  const { saveError, error, savedAt } = useKnotworkStore.getState();
  expect(saveError).toContain(refused.message);
  // A failed write is not an unreadable wedding: writes are still accepted,
  // so the next one can land and clear this.
  expect(error).toBeNull();
  // The point of the message: the user must not be told this was saved.
  expect(savedAt).toBeNull();
});

test("a save the browser aborts without saying why is not put on screen as \"null\"", async () => {
  set.mockImplementation(() => Promise.reject(null));
  useKnotworkStore.getState().setSlice("event", { coupleNames: "Alex & Sam" });
  await vi.advanceTimersByTimeAsync(0);

  expect(useKnotworkStore.getState().saveError).toBe("The wedding could not be saved: the browser stopped the save");
});

test("a save that works after one failed says so once", async () => {
  set.mockImplementationOnce(() => Promise.reject(refused)).mockImplementation(async () => {});
  for (const name of ["One", "Two", "Three"]) {
    useKnotworkStore.getState().setSlice("event", { coupleNames: name });
    await vi.advanceTimersByTimeAsync(0);
  }

  expect(reportProblem.mock.calls.filter(([what]) => what === "saving on this device worked again")).toHaveLength(1);
});
