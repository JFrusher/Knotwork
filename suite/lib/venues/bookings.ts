import type { CallSheet } from "@/lib/suppliers/callSheet";
import { TABLE_KINDS, TABLE_KIND_NAMES, tooMany, type VenuePage } from "./page";

/*
 * What a venue is told about a booked wedding, from the sheet the couple shares.
 * Anyone can send a venue a sheet, so nothing in it is taken to be the shape it says.
 */

type Tables = NonNullable<CallSheet["room"]>["tables"];
const tablesIn = (room: CallSheet["room"]): Tables => (Array.isArray(room?.tables) ? room.tables.filter(Boolean) : []);

/** The first sitting and any further ones: the same tables are laid again, so each is looked at alone. */
function sittingsOf(sheet: CallSheet): Array<{ name: string | null; tables: Tables }> {
  const further = Array.isArray(sheet.sittings) ? sheet.sittings : [];
  return [{ name: null, tables: tablesIn(sheet.room) }, ...further.map((sitting) => ({ name: typeof sitting?.name === "string" && sitting.name ? sitting.name : "Another sitting", tables: tablesIn(sitting?.room) }))];
}

const at = (name: string | null) => (name ? `At ${name}, ` : "");

/** Where the couple's plan asks for more than the venue's page says it has. */
export function stockWarnings(sheet: CallSheet, page: Pick<VenuePage, "stock" | "maxGuests">): string[] {
  const coming = sheet.numbers?.coming;
  return [
    ...(page.maxGuests && typeof coming === "number" && coming > page.maxGuests ? [`${coming} guests are coming. Your page says you seat ${page.maxGuests}.`] : []),
    ...sittingsOf(sheet).flatMap(({ name, tables }) =>
      tooMany(tables, page.stock).map(({ kind, uses, has }) => `${at(name)}${name ? "the" : "The"} plan has ${uses} ${TABLE_KIND_NAMES[kind].toLowerCase()} tables. Your page lists ${has}.`),
    ),
  ];
}

/** "11 Round, 1 Top table" for each sitting that has tables in the room shared. */
export function tablesLaid(sheet: CallSheet): Array<{ name: string | null; summary: string }> {
  return sittingsOf(sheet)
    .filter(({ tables }) => tables.length > 0)
    .map(({ name, tables }) => ({
      name,
      summary: TABLE_KINDS.flatMap((kind) => {
        const count = tables.filter((table) => table.type === kind).length;
        return count > 0 ? [`${count} ${TABLE_KIND_NAMES[kind]}`] : [];
      }).join(", "),
    }));
}
