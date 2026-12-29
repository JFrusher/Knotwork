import { describe, expect, it } from "vitest";
import { addItem, addSetup, removeItem, updateItem, layTable } from "./actions";
import { needs } from "./needs";

describe("table setups", () => {
  const start = () => addSetup({ setups: [] }, "simple");

  it("starts from a ready-made setup, or from nothing", () => {
    expect(start().slice.setups[0].place.map((item) => item.name)).toContain("Plate");
    expect(addSetup({ setups: [] }, "blank").slice.setups[0]).toMatchObject({ name: "New setup", place: [], middle: [] });
  });

  it("adds a thing where its kind belongs, and changes and removes it there", () => {
    const { slice, id } = start();
    const added = addItem(slice, id, "candle");
    expect(added.slice.setups[0].middle.at(-1)?.kind).toBe("candle");
    const moved = updateItem(added.slice, id, added.id, { x: 3 });
    expect(moved.setups[0].middle.at(-1)?.x).toBe(3);
    expect(removeItem(moved, id, added.id)).toEqual(slice);
  });

  it("lays a table one way at a time", () => {
    const first = start();
    const second = addSetup(first.slice, "formal");
    const one = layTable(second.slice, first.id, "t1", true);
    const other = layTable(one, second.id, "t1", true);
    expect(other.setups.map((setup) => setup.tableIds)).toEqual([[], ["t1"]]);
  });

  it("counts a place thing for every chair and a middle thing for every table", () => {
    const rows = needs(start().slice.setups[0], [8, 10]);
    expect(rows.find((row) => row.name === "Plate")?.total).toBe(18);
    expect(rows.find((row) => row.name === "Flowers")?.total).toBe(2);
  });
});

it("counts things with their names rubbed out by what they are, not as one heap", () => {
  const made = addSetup({ setups: [] }, "simple");
  const setup = made.slice.setups[0]!;
  const blank = { ...setup, place: setup.place.slice(0, 2).map((item) => ({ ...item, name: "" })), middle: [] };
  expect(needs(blank, [8]).map((row) => row.total)).toEqual([8, 8]);
});
