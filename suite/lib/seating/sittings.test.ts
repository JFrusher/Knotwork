import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { expect, it } from "vitest";
import { atSitting, readSittings } from "./sittings";
import type { Knotwork } from "@jfrusher/knotwork";

const dinner = {
  id: "s1",
  name: "Dinner",
  room: { width: 900 },
  tables: {
    a: { id: "a", seatMode: "seat", assignedGuestIds: ["ada", "bo", "gone"] },
    b: { id: "b", seatMode: "table", assignedGuestIds: ["bo", "cy", "gone"] },
  },
};

const doc = migrate({
  ...emptyKnotwork(),
  guests: {
    ada: { id: "ada", rsvpStatus: "confirmed" },
    bo: { id: "bo", rsvpStatus: "declined" },
    cy: { id: "cy", rsvpStatus: "pending" },
  },
  sittings: { sittings: [dinner, { name: "no id" }] },
});

it("gets anyone removed or not coming out of their chair, keeping seat numbers", () => {
  const [sitting, ...others] = readSittings(doc);
  expect(others).toEqual([]);
  expect(sitting).toMatchObject({ name: "Dinner", room: { width: 900 } });
  expect(sitting!.tables["a"]!["assignedGuestIds"]).toEqual(["ada", null, null]);
  expect(sitting!.tables["b"]!["assignedGuestIds"]).toEqual(["cy"]);
});

it("is empty for a wedding with one sitting", () => {
  expect(readSittings(migrate(emptyKnotwork()))).toEqual([]);
});

it("draws nothing of the first sitting's room in another that has none of its own", () => {
  const doc = { ...emptyKnotwork(), seating: { tables: {}, zones: { z: { id: "z" } } } } as unknown as Knotwork;
  const there = atSitting(doc, { id: "s1", name: "Dinner", tables: {} });
  expect((there.seating as { zones?: unknown }).zones).toBeUndefined();
});

it("gives an evening guest no chair at a further sitting", () => {
  const doc = {
    ...emptyKnotwork(),
    guests: { ada: { id: "ada", invitedTo: ["party"] } },
    rsvp: { events: [{ id: "party", name: "Party", meal: false }] },
    sittings: { sittings: [{ id: "s1", name: "Dinner", tables: { a: { id: "a", assignedGuestIds: ["ada"] } } }] },
  } as unknown as Knotwork;
  expect(readSittings(doc)[0]!.tables["a"]!["assignedGuestIds"]).toEqual([]);
});
