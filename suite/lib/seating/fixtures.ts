import { newGuest, newTable } from "@/lib/model/factories";
import type { Constraint, Guest, Table, Zone } from "@/lib/model/types";
import { emptySeatingBrief, type SeatingBrief } from "./brief";
import { rng, type Plan as EnginePlan } from "@jfrusher/knotwork/seating";

/** The engine's plan holding the app's own guests and tables, as the app hands it over. */
export type Plan = Omit<EnginePlan, "guests" | "tables" | "constraints" | "zones" | "brief"> & {
  guests: Map<string, Guest>;
  tables: Table[];
  constraints: Constraint[];
  zones: Zone[];
  brief: SeatingBrief;
};

/** Test weddings, built the same way every time. */
const guest = (id: string, over: Partial<Guest>) => newGuest({ id, rsvpStatus: "confirmed", ...over });
const table = (id: string, x: number, y: number, capacity: number): Table => newTable({ id, label: id, x, y, capacity });

export function planOf(guests: Guest[], tables: Table[], over: Partial<Plan> = {}): Plan {
  return { guests: new Map(guests.map((g) => [g.id, g])), tables, constraints: [], zones: [], brief: emptySeatingBrief(), couple: new Set(), ...over };
}

/** 24 guests: six families of four, three to a side's group; three tables of eight in a row. */
export function smallFamilies(): Plan {
  const guests: Guest[] = [];
  for (let f = 0; f < 6; f++) {
    for (let m = 0; m < 4; m++) guests.push(guest(`f${f}m${m}`, { familyId: `f${f}`, groupId: f < 3 ? "A" : "B", side: f < 3 ? "a" : "b" }));
  }
  return planOf(guests, [table("t1", 0, 0, 8), table("t2", 200, 0, 8), table("t3", 400, 0, 8)]);
}

/** 180 guests: twelve groups of fifteen, each five families of three; twenty tables of ten in a 5 by 4 grid. */
export function bigWedding(): Plan {
  const guests: Guest[] = [];
  for (let gr = 0; gr < 12; gr++) {
    for (let f = 0; f < 5; f++) {
      for (let m = 0; m < 3; m++) guests.push(guest(`g${gr}f${f}m${m}`, { groupId: `G${gr}`, familyId: `G${gr}F${f}`, side: gr % 2 ? "a" : "b" }));
    }
  }
  const tables = Array.from({ length: 20 }, (_, i) => table(`t${String(i).padStart(2, "0")}`, (i % 5) * 200, Math.floor(i / 5) * 200, 10));
  return planOf(guests, tables);
}

/** Ten guests and eight seats. */
export function tight(): Plan {
  return planOf(Array.from({ length: 10 }, (_, i) => guest(`p${i}`, {})), [table("t1", 0, 0, 4), table("t2", 200, 0, 4)]);
}

/** 112 guests in 40 families of one to five, seven groups, a dozen "together" and "apart" pairs: nothing tiles neatly. */
export function unevenWedding(seed = 42): Plan {
  const r = rng(seed);
  const guests: Guest[] = [];
  for (let f = 0, n = 0; f < 40; f++) {
    const size = 1 + Math.floor(r() * 5);
    for (let m = 0; m < size; m++) guests.push(guest(`x${String(n++).padStart(3, "0")}`, { familyId: size > 1 ? `F${f}` : null, groupId: `G${f % 7}`, side: f % 2 ? "a" : "b" }));
  }
  const tables = Array.from({ length: Math.ceil(guests.length / 8) + 1 }, (_, i) => table(`t${String(i).padStart(2, "0")}`, (i % 4) * 200, Math.floor(i / 4) * 200, 8));
  const pick = () => guests[Math.floor(r() * guests.length)]!.id;
  const constraints = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, kind: i % 3 ? ("together" as const) : ("apart" as const), guestIds: [pick(), pick()] as [string, string], note: "" })).filter((c) => c.guestIds[0] !== c.guestIds[1]);
  return planOf(guests, tables, { constraints });
}
