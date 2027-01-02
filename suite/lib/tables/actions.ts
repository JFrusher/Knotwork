import { newId } from "@/lib/model/ids";
import type { VenueSetup } from "@/lib/venues/page";
import type { SetupItem, SetupItemKind, TableSetup, TableSetups } from "@/lib/model/types";
import { EXAMPLES, newItem } from "./examples";
import { KINDS, type Where } from "./kinds";

const change = (slice: TableSetups, id: string, to: (setup: TableSetup) => TableSetup): TableSetups => ({
  ...slice,
  setups: slice.setups.map((setup) => (setup.id === id ? to(setup) : setup)),
});

/** A new setup from a ready-made one, or an empty one when `exampleId` names none. */
export function addSetup(slice: TableSetups, exampleId: string): { slice: TableSetups; id: string } {
  const example = EXAMPLES.find((candidate) => candidate.id === exampleId);
  const lines = (from: (typeof EXAMPLES)[number]["place"]) => from.map(([kind, patch]) => newItem(newId("item"), kind, patch));
  const setup: TableSetup = {
    id: newId("setup"),
    name: example?.name ?? "New setup",
    place: lines(example?.place ?? []),
    middle: lines(example?.middle ?? []),
    tableIds: [],
  };
  return { slice: { ...slice, setups: [...slice.setups, setup] }, id: setup.id };
}

export const removeSetup = (slice: TableSetups, id: string): TableSetups => ({ ...slice, setups: slice.setups.filter((setup) => setup.id !== id) });

export const renameSetup = (slice: TableSetups, id: string, name: string): TableSetups => change(slice, id, (setup) => ({ ...setup, name }));

/** The venue's newer setup laid over theirs, which keeps its name and its tables. */
export const takeVenues = (slice: TableSetups, id: string, now: VenueSetup): TableSetups =>
  change(slice, id, ({ cloth: _before, ...setup }) => {
    const own = (items: VenueSetup["place"]) => items.map((item) => ({ ...item, id: newId("item") }));
    return { ...setup, ...(now.cloth ? { cloth: now.cloth } : {}), place: own(now.place), middle: own(now.middle), from: { ...setup.from!, taken: JSON.stringify(now) } };
  });

/** Theirs left as it is; the venue's newer one is not offered again. */
export const keepOwn = (slice: TableSetups, id: string, now: VenueSetup): TableSetups =>
  change(slice, id, (setup) => ({ ...setup, from: { ...setup.from!, taken: JSON.stringify(now) } }));

/** No longer linked to the venue it came from, so its page is not looked at again. */
export const forgetVenue = (slice: TableSetups, id: string): TableSetups => change(slice, id, ({ from: _venue, ...setup }) => setup);

/** The couple's own tablecloth, or none, which follows Our style again. */
export const setCloth = (slice: TableSetups, id: string, cloth: string | null): TableSetups =>
  change(slice, id, ({ cloth: _before, ...setup }) => (cloth ? { ...setup, cloth } : setup));

export function addItem(slice: TableSetups, setupId: string, kind: SetupItemKind): { slice: TableSetups; id: string } {
  const where: Where = KINDS[kind].where;
  const item = newItem(newId("item"), kind);
  return { slice: change(slice, setupId, (setup) => ({ ...setup, [where]: [...setup[where], item] })), id: item.id };
}

/** Change one thing, at a place or in the middle, whichever holds it. */
export function updateItem(slice: TableSetups, setupId: string, itemId: string, patch: Partial<SetupItem>): TableSetups {
  const to = (items: SetupItem[]) => items.map((item) => (item.id === itemId ? { ...item, ...patch } : item));
  return change(slice, setupId, (setup) => ({ ...setup, place: to(setup.place), middle: to(setup.middle) }));
}

export function removeItem(slice: TableSetups, setupId: string, itemId: string): TableSetups {
  const without = (items: SetupItem[]) => items.filter((item) => item.id !== itemId);
  return change(slice, setupId, (setup) => ({ ...setup, place: without(setup.place), middle: without(setup.middle) }));
}

/** Lay a table this way, or stop. A table is laid one way, so it leaves any other. */
export function layTable(slice: TableSetups, setupId: string, tableId: string, on: boolean): TableSetups {
  return {
    ...slice,
    setups: slice.setups.map((setup) => {
      const others = setup.tableIds.filter((id) => id !== tableId);
      if (setup.id === setupId) return { ...setup, tableIds: on ? [...others, tableId] : others };
      return on ? { ...setup, tableIds: others } : setup;
    }),
  };
}
