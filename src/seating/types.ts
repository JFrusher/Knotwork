/**
 * What the engine reads, and no more. An app's own guests and tables carry far
 * more than this and can be passed as they are.
 */
export interface SeatingGuest {
  id: string;
  groupId: string | null;
  subgroupId: string | null;
  /** The household: seated together where a table has room. */
  familyId: string | null;
  /** The guest who brought this one. */
  plusOneOf: string | null;
  /** "a" or "b" for one side of the couple; anything else is neither. */
  side: string;
  /** A guest tagged "child" or "kid" counts as a child. */
  tags: string[];
}

export interface SeatingTable {
  id: string;
  capacity: number;
  /** Where the table stands, in any unit: only distances between tables count. */
  x: number;
  y: number;
  /** "top-table" and "kids" mean something; anything else is an ordinary table. */
  designation: string | null;
}

/** A marked area of the floor, such as a band or a bar, by its top-left corner. */
export interface SeatingZone {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SeatingConstraint {
  kind: "together" | "apart";
  guestIds: [string, string];
}

/** One thing the couple want. A `weight` runs from 1 to 10, and 10 is close to a must. */
export type SeatingRule = {
  /** The caller's note of where a rule came from. The engine does not read it. */
  by?: string;
} & (
  | { kind: "topTable"; guestIds: string[] }
  | { kind: "kids"; mode: "with-parents" | "kids-table" | "either" }
  | { kind: "sides"; mode: "mix" | "keep" }
  | { kind: "nearZone" | "awayFromZone"; zoneId: string; guestIds: string[] }
  | { kind: "onTables" | "notOnTables" | "nearTables"; guestIds: string[]; tableIds: string[]; weight: number }
  | { kind: "sameTable" | "spreadOut" | "nearEachOther" | "nearTopTable" | "awayFromTopTable"; guestIds: string[]; weight: number }
  | { kind: "farApart"; guestIds: string[]; otherIds: string[]; weight: number }
  | { kind: "maxPerTable"; guestIds: string[]; max: number; weight: number }
  /** At least `max` of the guests at the table of `otherIds`. Only the annealing engine acts on it. */
  | { kind: "atLeast"; guestIds: string[]; otherIds: string[]; max: number; weight: number }
  /** Each family at one table; `guestIds` are the guests this does not ask it of. Only the annealing engine acts on it. */
  | { kind: "eachFamily"; guestIds: string[]; weight: number }
  /** Two guests on neighbouring chairs: the engine gets them to one table, the app gives them the chairs. */
  | { kind: "nextTo"; guestIds: string[]; weight: number }
);

export interface SeatingPriorities {
  rules: SeatingRule[];
  emphasis: "families-tight" | "mix-sides" | "even-tables";
}
