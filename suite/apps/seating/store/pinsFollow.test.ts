import { expect, test, vi } from "vitest";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { readDoc, writeDoc } = await import("./sliceBridge");
const { emptyKnotwork } = await import("@jfrusher/knotwork");

function wedding(seatingBrief: unknown) {
  const doc = {
    ...emptyKnotwork(),
    guests: { g1: { id: "g1", firstName: "Ann", assignedTableId: "t1" }, g2: { id: "g2", firstName: "Bea", assignedTableId: "t1" } },
    seating: { tables: { t1: { id: "t1", label: "T1", capacity: 4, assignedGuestIds: ["g1", "g2"] }, t2: { id: "t2", label: "T2", capacity: 4, assignedGuestIds: [] } } },
    seatingBrief,
  };
  useKnotworkStore.setState({ status: "ready", error: null, raw: doc as unknown as Record<string, unknown>, doc: doc as never, past: [], future: [] });
}

const pinsNow = () => (useKnotworkStore.getState().raw["seatingBrief"] as { pins?: Record<string, string>; future?: number } | undefined)?.pins;
const moveG1To = (tableId: string | null) => {
  const plan = readDoc();
  writeDoc({ ...plan, guests: { ...plan.guests, g1: { ...plan.guests["g1"]!, assignedTableId: tableId } } }, { label: "moving" });
};

test("moving a pinned guest by hand takes their pin to the new table, in the same undo step", () => {
  wedding({ pins: { g1: "t1" }, future: 1 });
  moveG1To("t2");
  expect(pinsNow()).toEqual({ g1: "t2" });
  expect(useKnotworkStore.getState().past).toHaveLength(1);
});

test("what else the brief holds is kept", () => {
  wedding({ pins: { g1: "t1" }, future: 1 });
  moveG1To("t2");
  expect((useKnotworkStore.getState().raw["seatingBrief"] as { future: number }).future).toBe(1);
});

test("taking a pinned guest off their table leaves the pin", () => {
  wedding({ pins: { g1: "t1" } });
  moveG1To(null);
  expect(pinsNow()).toEqual({ g1: "t1" });
});

test("a wedding with no pins is written without a brief", () => {
  wedding(undefined);
  moveG1To("t2");
  expect(useKnotworkStore.getState().raw["seatingBrief"]).toBeUndefined();
});
