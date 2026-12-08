/** The public table calculator: how many tables a guest count needs. */
export interface TableChoices {
  guests: number;
  /** Seats at each guest table. */
  seats: number;
  /** Seats at a top table, or 0 for none. */
  top: number;
}

export interface TablePlan {
  tables: number;
  spare: number;
}

export function tablesFor({ guests, seats, top }: TableChoices): TablePlan {
  if (seats < 1) throw new Error("A table needs at least one seat.");
  const rest = Math.max(0, guests - top);
  const tables = Math.ceil(rest / seats);
  return { tables, spare: tables * seats + top - guests };
}
