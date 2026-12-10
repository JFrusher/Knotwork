import { expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { offerIn, planAction } from "./actions";
import { assistantContext } from "./context";
import { briefReply, briefRulesFrom, type BriefDraft } from "./drafts";
import { redact } from "./mentions";
import { readGuests, readSeating } from "@/lib/model/slices";

/** Wishes in her words, through the model's tag, into the saved brief, then a full re-seat that honours them. */
it("wishes naming a zone and a table after guests are saved, and the re-seat follows them", () => {
  const names = ["Tobias", "Ann", "Bea", "Cal", "Dee", "Eve", "Fay", "Gus"];
  const table = (id: string, label: string, x: number, extra = {}) => ({ id, label, capacity: 4, x, y: 0, assignedGuestIds: [], ...extra });
  const raw: Record<string, unknown> = {
    ...emptyKnotwork(),
    guests: Object.fromEntries(names.map((n, i) => [`g${i}`, { id: `g${i}`, firstName: n, lastName: "Okafor", rsvpStatus: "confirmed", assignedTableId: null }])),
    seating: {
      tables: { far: table("far", "Eve table", 0), near: table("near", "Table 2", 1000), top: table("top", "Top", 500, { designation: "top-table" }) },
      zones: { z1: { id: "z1", label: "Tobias corner", shape: "rect", x: 950, y: -50, width: 100, height: 100, colour: "" } },
    },
  };
  const doc = migrate(raw);
  const { wedding, people, ids } = assistantContext(doc, raw, "2027-01-01");
  const facts = {
    today: "2027-01-01", date: wedding.date, day: wedding.day, zones: wedding.plan.zones,
    tables: wedding.tables.map((t) => t.label), codes: new Set(Object.keys(ids)),
  };
  expect(facts.zones).toEqual(["G1 corner"]);
  expect(facts.tables).toContain("G6 table");

  // G2 is Ann, G3 Bea, G4 Cal. What the model sends back, seeing labels as codes.
  const rule = (over: Partial<BriefDraft["rules"][number]>) => ({ kind: "", mode: "", zone: "", guests: [] as string[], tables: [] as string[], others: [] as string[], max: 0, weight: 5, ...over });
  const reply = briefReply({
    say: "Done.",
    rules: [
      rule({ kind: "topTable", guests: ["G2"] }),
      rule({ kind: "nearZone", zone: "G1 corner", guests: ["G3"] }),
      rule({ kind: "onTables", tables: ["G6 table"], guests: ["G4"], weight: 10 }),
    ],
  }, facts);
  const offer = offerIn(reply)!;
  expect(offer.id).toBe("save-brief");
  const seating = readSeating(doc);
  const rules = briefRulesFrom(offer.pins, ids, Object.values(seating.zones), Object.values(seating.tables), (t) => redact(t, people));
  expect(rules.map((r) => r.kind)).toEqual(["topTable", "nearZone", "onTables"]);

  const saved = planAction("save-brief", doc, { rules });
  if (!saved || saved.kind !== "write") throw new Error("save-brief gave no write plan");
  const withBrief = { ...raw, ...Object.fromEntries(saved.slices(raw)) };

  const reseat = planAction("reseat-all", migrate(withBrief));
  if (!reseat || reseat.kind !== "write") throw new Error("reseat-all gave no write plan");
  const guests = readGuests(migrate({ ...withBrief, ...Object.fromEntries(reseat.slices(withBrief)) }));
  expect(guests["g1"]!.assignedTableId).toBe("top");
  expect(guests["g2"]!.assignedTableId).toBe("near");
  expect(guests["g3"]!.assignedTableId).toBe("far");
  expect(Object.values(guests).every((g) => g.assignedTableId)).toBe(true);
});
