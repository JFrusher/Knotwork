import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { expect, it } from "vitest";
import { readSittings } from "./sittings";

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
