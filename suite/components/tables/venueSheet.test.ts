import { describe, expect, it } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { guestName, readGuests } from "@/lib/model/slices";
import { nodeFontSource } from "@/lib/pdf/nodeFontSource";
import { textOf } from "@/lib/pdf/readPdf";
import { addSetup, layTable } from "@/lib/tables/actions";
import { allNeeds, alike } from "@/lib/tables/sheet";
import { renderVenuePack } from "@/lib/tables/render/pdf/venuePack";
import type { TableSetups } from "@/lib/model/types";
import { venueSheet } from "./venueSheet";

const example = migrate(JSON.parse(readFileSync("public/fixtures/example-wedding.knotwork.json", "utf8")));

/** The example wedding with the top table laid one way and tables 1 to 3 another. */
function laid() {
  const idOf = (label: string) => Object.values(example.seating.tables as Record<string, { id: string; label: string }>).find((table) => table.label === label)!.id;
  const formal = addSetup({ setups: [] }, "formal");
  const simple = addSetup(formal.slice, "simple");
  let slice: TableSetups = layTable(simple.slice, formal.id, idOf("Top table"), true);
  for (const label of ["Table 1", "Table 2", "Table 3"]) slice = layTable(slice, simple.id, idOf(label), true);
  return { ...example, tableSetups: slice as unknown as Record<string, unknown> };
}

describe("what the venue is sent", () => {
  it("has every table, its size and how it is laid", () => {
    const sheet = venueSheet(laid());
    expect(alike(sheet.tables).map(({ kind, places, tables }) => [kind, places, tables.length])).toEqual([["Round", 8, 13], ["Top Table", 12, 1]]);
    expect(sheet.tables.filter((table) => table.setupId !== null).map((table) => table.label)).toEqual(["Table 1", "Table 2", "Table 3", "Top table"]);
    // 24 places at the three rounds and 12 at the top table.
    expect(allNeeds(sheet).find((need) => need.name === "Knife")?.total).toBeGreaterThanOrEqual(36);
  });

  it("prints the room, the sizes and both setups, and names no guest", async () => {
    const doc = laid();
    const bytes = await renderVenuePack(venueSheet(doc), { fontSource: nodeFontSource });
    if (process.env["OUT"]) writeFileSync(process.env["OUT"], bytes);
    const text = (await textOf(bytes)).text;
    for (const said of ["Table sizes and types", "Not decided yet", "Each place, the same at every chair", "Everything needed"]) expect(text).toContain(said);
    for (const guest of Object.values(readGuests(doc))) expect(text).not.toContain(guestName(guest));
  });

  it("prints a wedding with no tables yet", async () => {
    const bytes = await renderVenuePack(venueSheet(emptyKnotwork()), { fontSource: nodeFontSource });
    expect((await textOf(bytes)).text).toContain("0 tables");
  });
});
