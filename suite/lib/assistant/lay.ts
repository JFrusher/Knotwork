import type { Knotwork } from "@jfrusher/knotwork";
import { readSeating, readTableSetups } from "@/lib/model/slices";
import { hiddenToolIds } from "@/lib/model/toolbox";
import { addSetup, layTable } from "@/lib/tables/actions";
import { EXAMPLES } from "@/lib/tables/examples";
import { withoutContacts } from "./guard";
import type { ActionPlan } from "./actions";

/** How the tables are laid, for Charis: what is on them and which tables, never who sits there. */
export type LaidSent = {
  /** `code` is how she names one in a card or an offer. */
  setups: Array<{ code: string; name: string; atEachPlace: string[]; inTheMiddle: string[]; tables: string[] }>;
  /** Ready-made ways to lay a table that she can offer, by id. */
  readyMade: Array<{ id: string; name: string }>;
};

/** Where `ids` holds the table that was sent under this label. */
export const tableKey = (label: string) => `table:${label.trim().toLowerCase()}`;

/** Null where the wedding does not have the tool: then she has nothing to say about it and nothing to offer. */
export function laidSent(doc: Knotwork, clean: (text: string) => string): { laid: LaidSent | null; ids: Record<string, string> } {
  if (hiddenToolIds(doc).has("tables")) return { laid: null, ids: {} };
  const { tables } = readSeating(doc);
  const { setups } = readTableSetups(doc);
  const said = (text: string) => clean(withoutContacts(text));
  const byLabel: Record<string, string[]> = {};
  for (const table of Object.values(tables)) (byLabel[tableKey(clean(table.label))] ??= []).push(table.id);
  return {
    laid: {
      setups: setups.map((setup, i) => ({
        code: `T${i + 1}`,
        name: said(setup.name),
        atEachPlace: setup.place.map((item) => said(item.name)),
        inTheMiddle: setup.middle.map((item) => said(item.name)),
        tables: setup.tableIds.flatMap((id) => (tables[id] ? [clean(tables[id].label)] : [])),
      })),
      readyMade: EXAMPLES.map(({ id, name }) => ({ id, name })),
    },
    ids: Object.fromEntries([
      ...setups.map((setup, i) => [`T${i + 1}`, setup.id]),
      // A label with a guest's name in it is sent coded, so it is found again by what was sent. Two may share one.
      ...Object.entries(byLabel).map(([key, ids]) => [key, ids.join(",")]),
    ]),
  };
}

/**
 * Tables laid the ways she was asked for: each `[how, table]` is a setup's id or
 * a ready-made one's, and a table's ids joined by commas, or "" for every table. A later one
 * wins, so "all formal, the kids' table simple" is two.
 */
export function layTables(doc: Knotwork, wanted: Array<[how: string, tableId: string]>, leave: Set<string>): ActionPlan | null {
  if (hiddenToolIds(doc).has("tables")) return null;
  const tables = Object.values(readSeating(doc).tables).sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }));
  const now = readTableSetups(doc);
  const chosen = new Map<string, string>();
  for (const [how, tableId] of wanted) {
    const example = EXAMPLES.find((candidate) => candidate.id === how);
    // Asked for a ready-made one again, it is the one they made from it, not a second of the same name.
    const way = now.setups.find((setup) => setup.id === how || setup.name === example?.name)?.id ?? example?.id;
    if (!way) continue;
    for (const table of tables) if (tableId === "" || tableId.split(",").includes(table.id)) chosen.set(table.id, way);
  }

  let next = now;
  const made = new Map<string, string>();
  const steps = tables.flatMap((table) => {
    const how = chosen.get(table.id);
    if (!how || leave.has(table.id) || now.setups.some((setup) => setup.id === how && setup.tableIds.includes(table.id))) return [];
    if (!now.setups.some((setup) => setup.id === how) && !made.has(how)) {
      const added = addSetup(next, how);
      next = added.slice;
      made.set(how, added.id);
    }
    const setupId = made.get(how) ?? how;
    next = layTable(next, setupId, table.id, true);
    return [{ key: table.id, name: table.label, to: next.setups.find((setup) => setup.id === setupId)!.name || "Unnamed", why: `${table.capacity} ${table.capacity === 1 ? "place" : "places"}` }];
  });
  if (steps.length === 0) return null;
  const many = `${steps.length} ${steps.length === 1 ? "table" : "tables"}`;
  return {
    id: "lay-tables",
    kind: "write",
    title: `Lay ${many}`,
    verb: steps.length === 1 ? "Lay it" : `Lay all ${steps.length}`,
    done: `Laid ${many}`,
    steps,
    slices: () => [["tableSetups", next]],
  };
}
