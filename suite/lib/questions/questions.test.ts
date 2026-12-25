import { expect, test } from "vitest";
import { addToBudget, addToNotes, supplierNamed } from "./questions";

test("an answer joins a moment's notes and nothing else changes", () => {
  const timeline = { keep: 1, blocks: [{ id: "a", notes: "Band", extra: true }, { id: "b" }] };
  expect(addToNotes(timeline, "a", "First dance song? At Last")).toEqual({
    keep: 1,
    blocks: [{ id: "a", notes: "Band\nFirst dance song? At Last", extra: true }, { id: "b" }],
  });
  expect(() => addToNotes(timeline, "gone", "x")).toThrow("no longer");
});

test("a chosen option joins the suppliers with its price and nothing else changes", () => {
  const crew = addToBudget({ keep: 1, teams: [{ id: "a", extra: true }] }, "b", { label: "Meadow Co", price: 820 });
  expect(crew).toMatchObject({ keep: 1, teams: [{ id: "a", extra: true }, { id: "b", name: "Meadow Co", cost: 820 }] });
  expect(supplierNamed(crew, "Meadow Co")?.["cost"]).toBe(820);
});
