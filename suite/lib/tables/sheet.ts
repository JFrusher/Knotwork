import type { Brings, TableSetup } from "@/lib/model/types";
import { needs, type Need } from "./needs";
import { placesAround } from "./places";
import type { TableShape } from "./shapes";

export interface VenueTable {
  id: string;
  label: string;
  /** "Round". */
  kind: string;
  /** "Ø 1.5 m". */
  size: string;
  /** Its centre in the room. */
  x: number;
  y: number;
  turn: number;
  shape: TableShape;
  /** How it is laid, or null when nobody has said. */
  setupId: string | null;
}

/** What the venue is sent, in centimetres. No guest is in it. */
export interface VenueSheet {
  couple: string;
  venue: string;
  date: string;
  room: {
    x: number;
    y: number;
    width: number;
    height: number;
    walls: { x1: number; y1: number; x2: number; y2: number }[];
    zones: { label: string; x: number; y: number; width: number; height: number }[];
    pillars: { x: number; y: number; radius: number }[];
  };
  tables: VenueTable[];
  setups: TableSetup[];
}

/** Who brings a thing, in words the venue would use. */
export const BROUGHT_BY: Record<Brings, string> = { venue: "The venue", us: "The couple", supplier: "A supplier" };

export const placesAt = (table: VenueTable): number => placesAround(table.shape).length;

/** Tables of one kind, size and number of places. */
export interface Alike {
  kind: string;
  size: string;
  places: number;
  tables: VenueTable[];
}

/** The different tables among these, the most common first. */
export function alike(tables: VenueTable[]): Alike[] {
  const groups = new Map<string, Alike>();
  for (const table of tables) {
    const places = placesAt(table);
    const key = `${table.kind}|${table.size}|${places}`;
    const group = groups.get(key) ?? { kind: table.kind, size: table.size, places, tables: [] };
    group.tables.push(table);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.tables.length - a.tables.length);
}

/** Each setup some table is laid with, and those tables. */
export function setupsInUse(sheet: Pick<VenueSheet, "setups" | "tables">): { setup: TableSetup; tables: VenueTable[] }[] {
  return sheet.setups
    .map((setup) => ({ setup, tables: sheet.tables.filter((table) => table.setupId === setup.id) }))
    .filter(({ tables }) => tables.length > 0);
}

/** Everything needed to lay every table, across all the setups. */
export function allNeeds(sheet: Pick<VenueSheet, "setups" | "tables">): Need[] {
  const rows = new Map<string, Need>();
  for (const { setup, tables } of setupsInUse(sheet)) {
    for (const need of needs(setup, tables.map(placesAt))) {
      const key = `${need.name}\u0000${need.brings}`;
      rows.set(key, { ...need, total: need.total + (rows.get(key)?.total ?? 0) });
    }
  }
  return [...rows.values()];
}
