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

  it("points to the reply link only while there is none", () => {
    const base = { event: { ...emptyKnotwork().event, date: "2027-06-12" }, guests: { b: { id: "b", firstName: "Bea", rsvpStatus: "pending" } } };
    const text = (rsvp: unknown) => brief(wedding({ ...base, rsvp }), "2027-01-04").moments.map((m) => m.text);
    expect(text({})).toContain("No reply link yet, so replies are typed in by hand.");
    expect(text({ links: { l: { scope: { kind: "all" }, closesAt: null } } })).not.toContain("No reply link yet, so replies are typed in by hand.");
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

  it("stays quiet about a guest apart from their people when no table with them has room", () => {
    const guest = (id: string, group: string, table: string) => [id, { id, firstName: id, groupId: group, rsvpStatus: "confirmed", assignedTableId: table }] as const;
    const tables = { t1: { id: "t1", label: "T1", capacity: 2 }, t2: { id: "t2", label: "T2", capacity: 2 }, t3: { id: "t3", label: "T3", capacity: 1 } };
    const { moments } = brief(
      wedding({
        event: { ...emptyKnotwork().event, date: "2027-09-01" },
        guests: Object.fromEntries([guest("a", "g", "t1"), guest("b", "g", "t1"), guest("c", "g", "t3"), guest("x", "h", "t2"), guest("y", "h", "t2")]),
        seating: { tables, groups: { g: { id: "g", name: "G" }, h: { id: "h", name: "H" } } },
      }),
      "2027-03-04",
    );
    expect(moments.some((m) => m.text.includes("nobody at their table"))).toBe(false);
  });

  it("counts the guests who are moved for their people, not the one swapped out to make room", () => {
    const g = (id: string, over: Record<string, unknown>) => [id, { id, firstName: id, rsvpStatus: "confirmed", ...over }] as const;
    const { moments } = brief(
      wedding({
        event: { ...emptyKnotwork().event, date: "2027-09-01" },
        guests: Object.fromEntries([g("a", { groupId: "g", assignedTableId: "t1" }), g("b", { groupId: "g", assignedTableId: "t1" }), g("x", { assignedTableId: "t1" }), g("c", { groupId: "g", assignedTableId: "t2" }), g("y", { assignedTableId: "t2" })]),
        seating: {
          tables: { t1: { id: "t1", label: "T1", capacity: 3 }, t2: { id: "t2", label: "T2", capacity: 3 } },
          groups: { g: { id: "g", name: "G" } },
        },
      }),
      "2027-03-04",
    );
    expect(moments.find((m) => m.text.includes("nobody at their table"))?.text).toBe("1 guest knows nobody at their table.");
  });
});

it("mentions group photos only once the day is close and none are listed", () => {
  const doc = (date: string) => migrate({ ...emptyKnotwork(), event: { date } });
  const said = (date: string) => brief(doc(date), "2027-01-01").moments.some((moment) => moment.text === "No group photos listed yet.");
  expect(said("2027-02-01")).toBe(true);
  expect(said("2027-09-01")).toBe(false);
});
