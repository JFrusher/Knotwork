import { expect, test, vi } from "vitest";

const idb = new Map<string, unknown>();
vi.mock("idb-keyval", () => ({
  keys: async () => [...idb.keys()],
  del: async (key: string) => void idb.delete(key),
}));

const { removeWeddingFromDevice } = await import("./removeFromDevice");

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
