import { migrate } from "@jfrusher/knotwork";
import { seatGuests } from "@/lib/guests/edit";
import { readGuests } from "@/lib/model/slices";
import { eveningOnly } from "./dining";

/**
 * An evening guest holds no chair, however they came to be one: their own
 * ticks, their host's, or an event that stopped having a meal.
 */
export function unseatEvening(raw: Record<string, unknown>): Record<string, unknown> {
  const doc = migrate(raw);
  const guests = readGuests(doc);
  const seated = [...eveningOnly(doc)].filter((id) => guests[id]?.assignedTableId);
  if (seated.length === 0) return raw;
  const next = seatGuests({ guests: (raw["guests"] ?? {}) as Record<string, unknown>, seating: (raw["seating"] ?? {}) as Record<string, unknown> }, seated, null);
  return { ...raw, guests: next.guests, seating: next.seating };
}
