/** The seating-problem standard, version 1. docs/RULES.md says what each rule means. */
export interface Person {
  id: string;
  /** Named facts, such as family, group or side. */
  attrs?: Record<string, string>;
  tags?: string[];
}

export interface Table {
  id: string;
  seats: number;
  /** Position in any unit: only distances between tables and places count. */
  x: number;
  y: number;
  tags?: string[];
}

/** A point in the room that is not a table, such as a band or a door. */
export interface Place {
  id: string;
  x: number;
  y: number;
}

/** Picks people or tables. `{ ids: [] }` picks nothing. */
export type Selector =
  | "all"
  | { ids: string[] }
  | { tag: string }
  | { attr: string; in?: string[] }
  | { not: Selector }
  | { any: Selector[] }
  | { every: Selector[] };

export type Rule = { label?: string } & (
  | { type: "share"; who: Selector; with?: Selector; same?: string; differ?: string; weight: number | "always" | "never" }
  | { type: "seat"; who: Selector; at: Selector; weight: number | "only" | "never"; otherwise?: number }
  | { type: "distance"; who: Selector; to: { tables: Selector } | { place: string }; want: "near" | "far"; weight: number | "must" }
  | { type: "gap"; who: Selector; with?: Selector; want: "near" | "far"; weight: number | "must" }
  | { type: "next"; who: Selector; with?: Selector; weight: number | "always" | "never" }
  | { type: "cluster"; by: string; weight: number }
  | { type: "limit"; who: Selector; max?: number; min?: number; when?: Selector; weight: number | "hard" }
  | { type: "balance"; weight: number }
);

export interface Problem {
  version: 1;
  people: Person[];
  tables: Table[];
  places?: Place[];
  rules: Rule[];
  /** Person id to table id: already there, and never moved. */
  fixed?: Record<string, string>;
}
