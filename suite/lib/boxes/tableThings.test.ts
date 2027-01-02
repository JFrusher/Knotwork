import { describe, expect, it } from "vitest";
import { addSetup } from "@/lib/tables/actions";
import { inCentimetres } from "@/components/tables/venueSheet";
import type { VenueTable } from "@/lib/tables/sheet";
import { tableThingsChanged, withTableThings } from "./tableThings";

const { slice } = addSetup({ setups: [] }, "formal");
const laid = { ...slice.setups[0]!, tableIds: ["a", "b"] };
const favour = laid.place.find((item) => item.kind === "favour")!;
const setup = { ...laid, place: laid.place.map((item) => ({ ...item, brings: item === favour ? ("us" as const) : ("venue" as const) })), middle: [] };
const table = (id: string) => ({ id, label: id, setupId: setup.id, shape: inCentimetres({ type: "round", capacity: 8 }, 1) }) as VenueTable;
const tables = { setups: [setup], tables: [table("a"), table("b")] };

describe("the table things as a box", () => {
  const boxes = withTableThings({ boxes: [] }, tables);

  it("holds only what the couple brings, counted over every place, and is made once", () => {
    expect(boxes.boxes[0]!.items.map(({ label, quantity }) => [label, quantity])).toEqual([[favour.name, 16]]);
    expect(withTableThings(boxes, tables)).toBe(boxes);
  });

  it("does not call a name typed with a stray space a change", () => {
    const spaced = { ...tables, setups: [{ ...setup, place: [{ ...favour, name: "Favour ", brings: "us" as const }] }] };
    expect(tableThingsChanged(withTableThings({ boxes: [] }, spaced).boxes[0]!, spaced)).toBe(false);
  });

  it("says when the tables have changed since", () => {
    expect(tableThingsChanged(boxes.boxes[0]!, tables)).toBe(false);
    expect(tableThingsChanged(boxes.boxes[0]!, { ...tables, tables: [table("a")] })).toBe(true);
  });
});
