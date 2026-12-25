import { expect, test } from "vitest";
import { addToNotes } from "./questions";

test("an answer joins a moment's notes and nothing else changes", () => {
  const timeline = { keep: 1, blocks: [{ id: "a", notes: "Band", extra: true }, { id: "b" }] };
  expect(addToNotes(timeline, "a", "First dance song? At Last")).toEqual({
    keep: 1,
    blocks: [{ id: "a", notes: "Band\nFirst dance song? At Last", extra: true }, { id: "b" }],
  });
  expect(() => addToNotes(timeline, "gone", "x")).toThrow("no longer");
});
