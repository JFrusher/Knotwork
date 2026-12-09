import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { brief } from "./brief";

const example = migrate(JSON.parse(readFileSync("public/fixtures/example-wedding.knotwork.json", "utf8")));
const wedding = (extra: Record<string, unknown>) => migrate({ ...emptyKnotwork(), ...extra });

describe("the brief", () => {
  it("counts down, then says what needs doing, with no names in what it asks", () => {
    const { headline, moments } = brief(example, "2028-04-15");
    expect(headline).toBe("47 days to go.");
    expect(moments.length).toBeLessThanOrEqual(3);
    expect(moments.map((m) => m.skill)).toContain("seating");
    for (const moment of moments) expect(moment.ask).not.toMatch(/Zainab|Thistlewood/);
  });

  it("leads with good news when there is some", () => {
    const { moments } = brief(
      wedding({
        event: { ...emptyKnotwork().event, date: "2027-06-12" },
        guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed" }, b: { id: "b", firstName: "Bea", rsvpStatus: "pending" } },
      }),
      "2027-03-04",
    );
    expect(moments[0]).toMatchObject({ tone: "celebrate", text: "100 days. A milestone worth a moment." });
    expect(moments[1]).toMatchObject({ tone: "nudge", text: "1 guest yet to reply.", skill: "chase" });
  });

  it("nags about guests who are in no group, without naming them", () => {
    const guests = Object.fromEntries(["a", "b", "c", "d"].map((id) => [id, { id, firstName: `Name${id}`, rsvpStatus: "confirmed" }]));
    const { moments } = brief(wedding({ event: { ...emptyKnotwork().event, date: "2027-06-12" }, guests }), "2027-01-04");
    const nag = moments.find((m) => m.text.includes("in no group"));
    expect(nag).toMatchObject({ tone: "nudge", text: "4 guests are in no group yet.", ask: "Help me finish grouping my guests", skill: "guests" });
    expect(nag!.ask).not.toMatch(/Name/);
  });

  it("does not nag when everyone is grouped", () => {
    const guests = Object.fromEntries(["a", "b"].map((id) => [id, { id, firstName: id, groupId: "g", rsvpStatus: "confirmed" }]));
    const { moments } = brief(wedding({ event: { ...emptyKnotwork().event, date: "2027-06-12" }, guests, seating: { groups: { g: { id: "g", name: "G" } } } }), "2027-01-04");
    expect(moments.some((m) => m.text.includes("in no group"))).toBe(false);
  });

  it("on the day, offers the run of the day and nothing else", () => {
    const { headline, moments } = brief(wedding({ event: { ...emptyKnotwork().event, date: "2027-06-12" } }), "2027-06-12");
    expect(headline).toBe("Today's the day.");
    expect(moments.map((m) => m.skill)).toEqual(["day"]);
  });

  it("with a seated plan, offers to seat the guests with no seat; with none seated, just says they need tables", () => {
    const base = { event: { ...emptyKnotwork().event, date: "2027-09-01" }, seating: { tables: { t1: { id: "t1", label: "T1", capacity: 8 } } } };
    const guest = (id: string, table: string | null) => [id, { id, firstName: id, groupId: "g", rsvpStatus: "confirmed", assignedTableId: table }] as const;
    const asks = (guests: Array<readonly [string, unknown]>) => brief(wedding({ ...base, guests: Object.fromEntries(guests) }), "2027-03-04").moments.map((m) => m.ask);
    expect(asks([guest("a", "t1"), guest("b", null)])).toContain("Seat the new guests");
    expect(asks([guest("a", null), guest("b", null)])).toContain("Who's still without a table?");
  });
});
