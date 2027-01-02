import { expect, test } from "vitest";
import type { CallSheet } from "@/lib/suppliers/callSheet";
import { stockWarnings, tablesLaid } from "./bookings";

const tables = (count: number) => ({ tables: Array.from({ length: count }, (_, i) => ({ id: `t${i}`, type: "round" })) }) as unknown as CallSheet["room"];
const sheet = (over: Partial<CallSheet>) => over as CallSheet;
const page = { maxGuests: 100, stock: [{ type: "round" as const, size: "", seats: 8, quantity: 10 }] };

test("a venue is told when a plan asks for more guests or tables than its page says", () => {
  expect(stockWarnings(sheet({ numbers: { coming: 106, toReply: 0, courses: [] }, room: tables(11) }), page)).toEqual([
    "106 guests are coming. Your page says you seat 100.",
    "The plan has 11 round tables. Your page lists 10.",
  ]);
});

test("each sitting is checked on its own, so tables laid twice are not counted twice", () => {
  const two = sheet({ room: tables(6), sittings: [{ name: "Dinner", room: tables(6) }] });
  expect(stockWarnings(two, page)).toEqual([]);
  expect(stockWarnings(sheet({ room: tables(6), sittings: [{ name: "Dinner", room: tables(12) }] }), page)).toEqual(["At Dinner, the plan has 12 round tables. Your page lists 10."]);
  expect(tablesLaid(two)).toEqual([
    { name: null, summary: "6 Round" },
    { name: "Dinner", summary: "6 Round" },
  ]);
});

test("a sheet that is not the shape it says warns of nothing rather than breaking the list", () => {
  const odd = sheet({ room: { tables: "many" }, sittings: [null, { name: { toString: 1, valueOf: 1 } }], numbers: { coming: "lots" } } as unknown as Partial<CallSheet>);
  expect(stockWarnings(odd, page)).toEqual([]);
  expect(tablesLaid(odd)).toEqual([]);
});
