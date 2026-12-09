import { expect, test, vi } from "vitest";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { pinGuest, unpinGuest } = await import("./pinning");
const { emptyKnotwork } = await import("@jfrusher/knotwork");

function wedding(capacity: number) {
  const doc = {
    ...emptyKnotwork(),
    guests: { g1: { id: "g1", firstName: "Ann", assignedTableId: "t1" }, g2: { id: "g2", firstName: "Bea", assignedTableId: "t1" } },
    seating: { tables: { t1: { id: "t1", label: "T1", capacity, assignedGuestIds: ["g1", "g2"] } } },
  };
  useKnotworkStore.setState({ status: "ready", error: null, raw: doc as unknown as Record<string, unknown>, doc: doc as never, past: [], future: [] });
}
const pins = () => (useKnotworkStore.getState().raw["seatingBrief"] as { pins?: Record<string, string> } | undefined)?.pins;

test("pins a guest, then unpins them", () => {
  wedding(4);
  expect(pinGuest("g1", "t1")).toBeNull();
  expect(pins()).toEqual({ g1: "t1" });
  unpinGuest("g1");
  expect(pins()).toEqual({});
});

test("says why when the table cannot hold the pins", () => {
  wedding(1);
  expect(pinGuest("g1", "t1")).toBeNull();
  expect(pinGuest("g2", "t1")).toMatch(/1 seats/);
});
