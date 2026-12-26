import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { extract } from "@/lib/library/items";
import { venuePageSchema } from "./page";

test("the example wedding's kept room can be published, with its tables as they were", () => {
  const room = extract("room", JSON.parse(readFileSync("public/fixtures/example-wedding.knotwork.json", "utf8")))!;
  const page = venuePageSchema.parse({ name: "The Barn", maxGuests: null, stock: [], layouts: [{ name: "Dinner", room }] });
  const tables = page.layouts[0]!.room.tables;
  expect(Object.keys(tables)).toEqual(Object.keys(room["tables"] as object));
  expect(Object.values(tables).flatMap((table) => table.assignedGuestIds).every((id) => id === null)).toBe(true);
});
