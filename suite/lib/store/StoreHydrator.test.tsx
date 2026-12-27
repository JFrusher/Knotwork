import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined }));
vi.mock("@/lib/seating/normalise", () => ({ reconcileLoadedDocument: async () => {} }));

const { useKnotworkStore } = await import("./useKnotworkStore");
const { StoreHydrator } = await import("./StoreHydrator");

beforeEach(() => {
  vi.useFakeTimers();
  useKnotworkStore.setState({
    status: "idle",
    hydrate: vi.fn(async () => {
      useKnotworkStore.setState({ status: "ready" });
    }),
    startCloudSync: vi.fn(async () => {
      useKnotworkStore.setState({ cloudStatus: "idle" });
    }),
    pullFromCloud: vi.fn(async () => {}),
  });
});

afterEach(() => {
  // The "suite" vitest project has no global afterEach, so Testing Library
  // does not auto-unmount between tests here (unlike "seating", which opts
  // into that via `globals: true`). Without this, the previous test's
  // visibilitychange listener stays live and double-counts.
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// The account's copy is followed live (LiveWedding), not polled.
test("does not poll the account while the tab is open", async () => {
  render(<StoreHydrator />);
  // flush the hydrate().then(...).then(startCloudSync) chain
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();

  await vi.advanceTimersByTimeAsync(120_000);
  expect(useKnotworkStore.getState().pullFromCloud).not.toHaveBeenCalled();
});

test("pulls when the tab becomes visible again", async () => {
  render(<StoreHydrator />);
  // flush the hydrate().then(...).then(startCloudSync) chain
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();

  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));

  expect(useKnotworkStore.getState().pullFromCloud).toHaveBeenCalledTimes(1);
});

test("does not pull on visibilitychange while the tab is hidden", async () => {
  render(<StoreHydrator />);
  // flush the hydrate().then(...).then(startCloudSync) chain
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();

  Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));

  expect(useKnotworkStore.getState().pullFromCloud).not.toHaveBeenCalled();
});

test("asks before leaving only while a save has failed", () => {
  const leaving = () => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };
  useKnotworkStore.setState({ saveError: null });
  render(<StoreHydrator />);
  expect(leaving()).toBe(false);

  act(() => useKnotworkStore.setState({ saveError: "The wedding could not be saved." }));
  expect(leaving()).toBe(true);

  act(() => useKnotworkStore.setState({ saveError: null }));
  expect(leaving()).toBe(false);
});
