/**
 * What changes if the guest list grows or shrinks by `change`: seats, tables,
 * spend, drinks, dietary needs and invitations. Worked out here from the
 * wedding as sent, so the numbers are exact where they can be and plainly an
 * estimate where they cannot; the model only says them in words.
 *
 * The same sums on the server, for Charis to explain, and in the browser, for
 * the card the couple can turn up and down.
 */
export interface RippleFacts {
  counts: { yes: number; waiting: number; eveningOnly?: number; dietary: Record<string, number> };
  tables: Array<{ capacity: number; seated: number }>;
  money: { budget: number | null; committed: number; left: number | null; drinksEstimate: number | null };
}

export interface Ripple {
  change: number;
  /** Everyone not said no, now and then. */
  guests: { now: number; then: number };
  /** With tables: seats left over after everyone expected, now and then, and tables of the usual size to find. */
  seats: { now: number; then: number; tables: number } | null;
  /** Spend that would grow with numbers at most: what is agreed so far, per guest. */
  spend: { perGuest: number; change: number; left: number | null } | null;
  /** The bar's estimate, per guest. */
  drinks: number | null;
  /** Dietary needs (a guest can have two), at the share there is now. */
  dietary: number;
}

export function ripple(wedding: RippleFacts, change: number): Ripple {
  const now = wedding.counts.yes + wedding.counts.waiting;
  // Evening guests take no seat.
  const late = wedding.counts.eveningOnly ?? 0;
  const then = Math.max(0, now + change);
  const delta = then - now;
  const meals = Math.max(0, then - late);
  const capacity = wedding.tables.reduce((sum, table) => sum + table.capacity, 0);
  const usual = Math.max(1, Math.round(capacity / Math.max(1, wedding.tables.length)));
  const needs = Object.values(wedding.counts.dietary).reduce((sum, n) => sum + n, 0);
  const perGuest = now > 0 ? wedding.money.committed / now : 0;
  return {
    change: delta,
    guests: { now, then },
    seats: wedding.tables.length ? { now: capacity - (now - late), then: capacity - meals, tables: capacity >= meals ? 0 : Math.ceil((meals - capacity) / usual) } : null,
    spend:
      perGuest > 0
        ? { perGuest: Math.round(perGuest), change: Math.round(perGuest * delta), left: wedding.money.left === null ? null : Math.round(wedding.money.left - perGuest * delta) }
        : null,
    drinks: wedding.money.drinksEstimate && now > 0 ? Math.round((wedding.money.drinksEstimate / now) * delta) : null,
    dietary: now > 0 ? Math.round((needs / now) * delta) : 0,
  };
}

const signed = (n: number) => (n > 0 ? `${n.toLocaleString()} more` : `${(-n).toLocaleString()} fewer`);

/** The ripple as plain lines, for Charis to explain and the card to show. */
export function rippleLines(r: Ripple, cash: (amount: number) => string): string[] {
  if (r.change === 0) return [`Guests: ${r.guests.now} expected, no change.`];
  const lines = [`Guests: ${r.guests.now} expected now, ${r.guests.then} then.`];
  if (r.seats) {
    lines.push(
      r.seats.then >= 0
        ? `Seats: ${r.seats.then} left over then (${r.seats.now} now), so no new table.`
        : `Seats: ${-r.seats.then} short then, about ${r.seats.tables} more ${r.seats.tables === 1 ? "table" : "tables"} of the usual size.`,
    );
  }
  if (r.spend) {
    lines.push(
      `Spend: up to ${r.spend.change > 0 ? `${cash(r.spend.change)} more` : `${cash(-r.spend.change)} less`} (estimate), at ${cash(r.spend.perGuest)} a guest agreed so far; costs that do not grow with numbers make it less.${r.spend.left === null ? "" : ` Budget left then: ${cash(r.spend.left)}.`}`,
    );
  }
  if (r.drinks) lines.push(`Drinks: about ${r.drinks > 0 ? `${cash(r.drinks)} more` : `${cash(-r.drinks)} less`} on the bar's estimate.`);
  if (r.dietary) lines.push(`Dietary needs: about ${signed(r.dietary)}, at the share there is now.`);
  lines.push(`Invitations: ${signed(r.change)} to ${r.change > 0 ? "send" : "print"}.`);
  return lines;
}
