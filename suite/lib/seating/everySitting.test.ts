import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { expect, it } from "vitest";
import { roomRows } from "@/apps/stationery/state/fromRoom";
import { supplierFacts } from "@/lib/assistant/sheet";
import { helperSheet } from "@/lib/helpers/helperSheet";
import { otherSeats } from "@/lib/model/seats";
import { shareSnapshot } from "@/lib/share/snapshot";
import { readGuests, readSeating } from "@/lib/model/slices";
import { callSheet } from "@/lib/suppliers/callSheet";

/** One guest at Table 1 for lunch and in seat 2 of the Long table for dinner. */
const table = (id: string, label: string, more: object) => ({ id, label, type: "round", capacity: 8, x: 100, y: 100, rotation: 0, seatMode: "table", ...more });
const wedding = (sittings: unknown[]) =>
  migrate({
    ...emptyKnotwork(),
    guests: { ada: { id: "ada", firstName: "Ada", rsvpStatus: "confirmed", dietary: "vegan" } },
    seating: { tables: { a: table("a", "Table 1", { assignedGuestIds: ["ada"] }) } },
    sittings: { sittings },
    crew: {
      teams: [{ id: "t", name: "Caterer", shares: ["diets", "room"] }],
      people: [{ id: "p", name: "Bo", teamId: null }],
      jobs: [{ id: "j", label: "Bring her shoes", teamId: null, personIds: ["p"], blockId: null, status: "todo", dueOn: "", links: { with: [{ kind: "guest", ref: "ada" }], at: [], nextTo: [], also: [] } }],
    },
  });
const dinner = { id: "d", name: "Dinner", tables: { z: table("z", "Long table", { seatMode: "seat", assignedGuestIds: [null, "ada"] }) } };

it("says both places wherever a guest is told where to sit", () => {
  const doc = wedding([dinner]);
  const also = "Dinner: Long table, seat 2";
  expect(otherSeats(doc).get("ada")).toBe(also);

  const shared = shareSnapshot(readGuests(doc), readSeating(doc), doc.event, { showPlan: false, ceremony: null, others: otherSeats(doc) });
  expect(shared.guests[0]).toMatchObject({ table: "Table 1", also });
  expect(roomRows(doc).rows[0]).toMatchObject({ Table: "Table 1", Place: `Table 1 · ${also}`, "Other Sittings": also });
  expect(JSON.stringify(helperSheet(doc, "p", null)!.jobs)).toContain(also);
});

it("gives a supplier each sitting's diets and room, and passes them to Charis", () => {
  const sheet = callSheet(wedding([dinner]), "t", null)!;
  expect(sheet.diets!.map((d) => d.table)).toEqual(["Table 1"]);
  expect(sheet.sittings).toMatchObject([{ name: "Dinner", diets: [{ table: "Long table" }], room: { tables: [{ label: "Long table" }] } }]);
  expect(JSON.parse(supplierFacts(sheet).facts).otherSittings[0].dietsByTable[0].table).toBe("Long table");
});

it("changes nothing already sent for a wedding with one sitting", () => {
  const doc = wedding([]);
  expect(callSheet(doc, "t", null)).not.toHaveProperty("sittings");
  expect(shareSnapshot(readGuests(doc), readSeating(doc), doc.event, { showPlan: false, ceremony: null, others: otherSeats(doc) }).guests[0]).not.toHaveProperty("also");
});
