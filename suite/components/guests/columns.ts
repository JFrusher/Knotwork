import type { SortKey } from "@/lib/guests/list";

/** What the list can show beside each name. */
export const COLUMNS = [
  { id: "reply", label: "Reply", sort: "reply" },
  { id: "table", label: "Table", sort: "table" },
  { id: "food", label: "Food", sort: "dietary" },
  { id: "course", label: "Main course" },
  { id: "side", label: "Side", sort: "side" },
  { id: "group", label: "Group", sort: "group" },
  { id: "household", label: "Household", sort: "household" },
  { id: "knownAs", label: "Known as" },
  { id: "tags", label: "Tags" },
] as const satisfies ReadonlyArray<{ id: string; label: string; sort?: SortKey }>;

export type ColumnId = (typeof COLUMNS)[number]["id"];

/** Per device, never in the wedding: a partner can have it their way. */
export const COLUMNS_KEY = "knotwork.guests.columns";
export const FIRST_COLUMNS: ColumnId[] = ["reply", "table", "food"];
