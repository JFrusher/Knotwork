import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { extract } from "@/lib/library/items";
import { tooMany, venuePageSchema, venueProblems } from "./page";

test("the example wedding's kept room can be published, with its tables as they were", () => {
  const room = extract("room", JSON.parse(readFileSync("public/fixtures/example-wedding.knotwork.json", "utf8")))!;
  const page = venuePageSchema.parse({ name: "The Barn", maxGuests: null, stock: [], layouts: [{ name: "Dinner", room }] });
  const tables = page.layouts[0]!.room.tables;
  expect(Object.keys(tables)).toEqual(Object.keys(room["tables"] as object));
  expect(Object.values(tables).flatMap((table) => table.assignedGuestIds).every((id) => id === null)).toBe(true);
});

test("a room is only measured against the table shapes the venue lists", () => {
  const stock = [{ type: "round" as const, size: "1.5 m", seats: 8, quantity: 1 }];
  const tables = [{ type: "round" }, { type: "round" }, { type: "square" }];
  expect(tooMany(tables, stock)).toEqual([{ kind: "round", uses: 2, has: 1 }]);
  expect(venueProblems(70, tables, { venue: "The Barn", stock, maxGuests: 60 }).map((p) => p.message)).toEqual([
    "You have 70 coming, The Barn seats 60.",
    "Round tables: your plan has 2, The Barn has 1.",
  ]);
});

test("a box left empty is named in plain words", () => {
  const page = { name: "The Barn", maxGuests: null, layouts: [], stock: [{ type: "round", size: "1.5 m", seats: 8, quantity: 0 }] };
  expect(venuePageSchema.safeParse(page).error!.issues[0]!.message).toBe("Say how many you have of each table size.");
});
