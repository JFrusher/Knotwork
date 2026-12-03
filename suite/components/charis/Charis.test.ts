import { expect, it } from "vitest";
import { bubbleAt, newEdit } from "./Charis";

it("tells a new edit from an undo, with the undo history full and quick repeats folded", () => {
  const older = { at: 1 };
  const latest = { at: 2 };
  expect(newEdit(older, latest)).toBe(true); // a new entry, though the history is no longer
  expect(newEdit(latest, { ...latest, at: 3 })).toBe(true); // a quick repeat, folded into the last entry
  expect(newEdit(latest, older)).toBe(false); // undo
  expect(newEdit(latest, latest)).toBe(false); // nothing new
  expect(newEdit(undefined, latest)).toBe(true);
  expect(newEdit(latest, undefined)).toBe(false); // undone to the start
});

it("puts the point bubble where it fits, and on the screen when it fits nowhere", () => {
  const screen = { width: 1000, height: 600 };
  expect(bubbleAt({ left: 100, top: 50, bottom: 100 }, screen)).toEqual({ left: 100, top: 108 });
  expect(bubbleAt({ left: 100, top: 450, bottom: 500 }, screen)).toEqual({ left: 100, bottom: 158 });
  // A table from 80 to 400: no room below or above.
  expect(bubbleAt({ left: 100, top: 80, bottom: 400 }, screen)).toEqual({ left: 100, top: 8, maxHeight: 584, overflowY: "auto" });
});
