import { expect, test, vi } from "vitest";

const idb = new Map<string, unknown>();
vi.mock("idb-keyval", () => ({
  keys: async () => [...idb.keys()],
  del: async (key: string) => void idb.delete(key),
  delMany: async (keys: string[]) => keys.forEach((key) => idb.delete(key)),
  get: async (key: string) => idb.get(key),
}));
vi.mock("./device", () => ({
  device: undefined,
  saveSettled: async (key: string, mine: unknown) => void idb.set(key, mine),
}));

const { removeWeddingFromDevice } = await import("./removeFromDevice");
const { useKnotworkStore } = await import("./useKnotworkStore");

test("removes the wedding and everything it left, and keeps the printer's calibration", async () => {
  for (const key of [
    "knotwork.document",
    "knotwork.cloud.link",
    "knotwork.copies",
    "knotwork.blob.font-1",
    "plaque.images",
    "plaque.printers",
    "plaque.printer.active",
  ]) {
    idb.set(key, {});
  }
  await removeWeddingFromDevice();
  expect([...idb.keys()]).toEqual(["plaque.printers", "plaque.printer.active"]);
});

test("removes which of the wedding's photos the Binder has ticked off, and keeps that this device has seen the tour", async () => {
  localStorage.setItem("knotwork.binder.taken.w1", '["shot-1"]');
  localStorage.setItem("knotwork.binder.taken.this-device", '["shot-2"]');
  localStorage.setItem("knotwork.tour.seen", "1");
  // The person's own choices for Charis go with them.
  localStorage.setItem("knotwork.charis.allow", '{"level":"chat"}');
  await removeWeddingFromDevice();
  expect(Object.keys(localStorage)).toEqual(["knotwork.tour.seen"]);
});

test("a last save as the page goes does not put the wedding back", async () => {
  useKnotworkStore.setState({ status: "ready", away: false });
  await removeWeddingFromDevice();
  // What the minutes counter does when the page is hidden on its way to the sign-in page.
  useKnotworkStore.getState().setSlice("tally", { minutes: 1 }, { silent: true });
  await new Promise((done) => setTimeout(done, 0));
  expect([...idb.keys()].filter((key) => !key.startsWith("plaque.printer"))).toEqual([]);
});
