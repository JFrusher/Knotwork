import { expect, test } from "vitest";
import { unseatEvening } from "./unseat";

const raw = (meal: boolean) => ({
  rsvp: { events: [{ id: "party", name: "Party", meal }] },
  guests: {
    host: { id: "host", firstName: "A", assignedTableId: "t", invitedTo: ["party"] },
    plus: { id: "plus", firstName: "B", assignedTableId: "t", plusOneOf: "host" },
  },
  seating: { tables: { t: { id: "t", label: "1", capacity: 4, assignedGuestIds: ["host", "plus"] } } },
});

test("an event that stops having a meal frees the chairs, plus-ones included", () => {
  const next = unseatEvening(raw(false)) as ReturnType<typeof raw>;
  expect(next.seating.tables.t.assignedGuestIds).not.toContain("host");
  expect(next.seating.tables.t.assignedGuestIds).not.toContain("plus");
  expect(next.guests.host.assignedTableId).toBeNull();
  expect(next.guests.plus.assignedTableId).toBeNull();
});

test("guests who eat keep their chairs, and nothing is rewritten", () => {
  const stored = raw(true);
  expect(unseatEvening(stored)).toBe(stored);
});
