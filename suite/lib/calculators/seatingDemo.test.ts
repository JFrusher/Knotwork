import { expect, test } from "vitest";
import { emptyKnotwork } from "@jfrusher/knotwork";
import { readGuests, readSeating } from "@/lib/model/slices";
import { keepSeating, parseNames, tableNames } from "./seatingDemo";

test("names split on lines and semicolons, not commas", () => {
  expect(parseNames("Ann Lee\nPatel, Maya; \n\n  Di ")).toEqual(["Ann Lee", "Patel, Maya", "Di"]);
});

test("names fill tables in order, the last table part full", () => {
  expect(tableNames(["a", "b", "c", "d", "e"], 2)).toEqual([["a", "b"], ["c", "d"], ["e"]]);
  expect(tableNames([], 4)).toEqual([]);
});

test("a table needs a seat", () => {
  expect(() => tableNames(["a"], 0)).toThrow();
});

test("kept names become guests, each seated at their table", () => {
  const empty = emptyKnotwork();
  const slices = keepSeating(empty, empty as unknown as Record<string, unknown>, ["Ann Lee", "Bo", "Cy Dee Ray"], 2);
  const doc = { ...empty, ...Object.fromEntries(slices) } as typeof empty;
  const guests = Object.values(readGuests(doc));
  expect(guests.map((guest) => [guest.firstName, guest.lastName])).toEqual([["Ann", "Lee"], ["Bo", ""], ["Cy", "Dee Ray"]]);
  const tables = Object.values(readSeating(doc).tables).sort((a, b) => a.label.localeCompare(b.label));
  expect(tables.map((table) => table.assignedGuestIds.length)).toEqual([2, 1]);
  expect(guests.every((guest) => guest.assignedTableId !== null)).toBe(true);
  expect(() => keepSeating(empty, empty as unknown as Record<string, unknown>, [], 2)).toThrow();
  expect(() => keepSeating(doc, doc as unknown as Record<string, unknown>, ["Zed"], 2)).toThrow();
});
