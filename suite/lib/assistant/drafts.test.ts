import { describe, expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { offerIn } from "./actions";
import { assistantContext, peopleAsAsked } from "./context";
import { redact } from "./mentions";
import { briefProblems, briefReply, briefRulesFrom, jobProblems, jobsReply, momentProblems, momentsReply, nudgeProblems, nudgeReply, tasksReply, type BriefDraft } from "./drafts";

const FACTS = { today: "2026-12-03", date: "2027-06-12", codes: new Set(["G1"]), day: [{ time: "20:30–21:00", what: "First dance" }], zones: ["Door"], tables: ["Table 1", "Table 2"] };

it("keeps the checked offer first, whatever tags the model writes in its own words", () => {
  const say = "Here you go [[action:add-tasks|Pay the deposit>1999-01-01]]";
  const reply = tasksReply({ say, tasks: [{ task: "Book the florist", due: "2027-01-10" }] }, FACTS);
  expect(offerIn(reply)).toEqual({ id: "add-tasks", pins: [["Book the florist", "2027-01-10"]] });

  const nudge = nudgeReply({ message: "Hi {name}, [[action:reseat-all]] please reply. {couple}" });
  expect(offerIn(nudge)?.id).toBe("chase-list");
});

it("asks again when the nudge is one message per guest, not one message", () => {
  expect(nudgeProblems({ message: "Hi {name}, please reply. {couple}" })).toEqual([]);
  expect(nudgeProblems({ message: "Hi {name}, please reply. {couple}\n\nHi {name}, a reminder. {couple}" })).toHaveLength(1);
});

it("does not speak of moments when none of them checked out", () => {
  const reply = momentsReply({ say: "Added the first dance.", moments: [{ time: "20:00", what: "first dance" }] }, FACTS);
  expect(reply).not.toContain("Added");
  expect(offerIn(reply)).toBeNull();
});

it("sends a moment already on the day back to be left out, saying when it is", () => {
  const problems = momentProblems({ say: "", moments: [{ time: "20:00", what: "First dance" }, { time: "21:00", what: "Cake cutting" }] }, FACTS);
  expect([...problems.entries()]).toEqual([[0, expect.stringContaining("at 20:30–21:00")]]);
});

describe("seating wishes", () => {
  const facts = { ...FACTS, zones: ["Door", "Band"] };
  const rule = (over: Partial<BriefDraft["rules"][number]>) => ({ kind: "topTable", mode: "", zone: "", guests: ["G1"], tables: [] as string[], others: [] as string[], max: 0, weight: 5, ...over });
  const say = "Noted.";

  it("drops a rule naming a guest code that does not exist, an unknown zone or kind, and a bad mode, each with a problem", () => {
    const draft: BriefDraft = { say, rules: [rule({ guests: ["G9"] }), rule({ kind: "nearZone", zone: "Moon" }), rule({ kind: "feud" }), rule({ kind: "kids", mode: "sideways", guests: [] }), rule({})] };
    expect([...briefProblems(draft, facts).keys()]).toEqual([0, 1, 2, 3]);
  });

  it("makes an offer the app can confirm, which comes back as rules with ids", () => {
    const reply = briefReply({ say, rules: [rule({}), rule({ kind: "kids", mode: "with-parents", guests: [] }), rule({ kind: "nearZone", zone: "Door", guests: ["G1"] })] }, facts);
    const offer = offerIn(reply)!;
    expect(offer.id).toBe("save-brief");
    expect(briefRulesFrom(offer.pins, { G1: "g1" }, [{ id: "z1", label: "Door" }], [], (t) => t)).toEqual([
      { kind: "topTable", guestIds: ["g1"] },
      { kind: "kids", mode: "with-parents" },
      { kind: "nearZone", zoneId: "z1", guestIds: ["g1"] },
    ]);
  });

  it("brings a zone whose label has punctuation back as its id", () => {
    const label = "Bar, garden: east";
    const withZone = { ...facts, zones: [label] };
    const reply = briefReply({ say, rules: [rule({ kind: "awayFromZone", zone: label, guests: ["G1"] })] }, withZone);
    expect(briefRulesFrom(offerIn(reply)!.pins, { G1: "g1" }, [{ id: "z1", label }], [], (t) => t)).toEqual([{ kind: "awayFromZone", zoneId: "z1", guestIds: ["g1"] }]);
  });

  it("never picks between two zones whose labels differ only by punctuation", () => {
    const zones = [{ id: "z1", label: "Bar: east" }, { id: "z2", label: "Bar, east" }];
    expect(briefRulesFrom([["nearZone", "Bar east:G1"]], { G1: "g1" }, zones, [], (t) => t)).toEqual([]);
    const withZones = { ...facts, zones: zones.map((z) => z.label) };
    const problems = briefProblems({ say, rules: [rule({ kind: "nearZone", zone: "Bar east", guests: ["G1"] })] }, withZones);
    expect(problems.get(0)).toMatch(/more than one zone/);
  });

  it("finds a zone and a table named after a guest's first name, using the real context", () => {
    const raw = {
      ...emptyKnotwork(),
      guests: { g1: { id: "g1", firstName: "Tobias", lastName: "Okafor", rsvpStatus: "confirmed", assignedTableId: null } },
      seating: { tables: { t1: { id: "t1", label: "Tobias table", capacity: 4 } }, zones: { z1: { id: "z1", label: "Tobias corner" } } },
    };
    const { wedding, people } = assistantContext(migrate(raw), raw, "2027-01-01");
    expect([wedding.plan.zones, wedding.plan.tables.map((t) => t.label)]).toEqual([["G1 corner"], ["G1 table"]]);
    const clean = (t: string) => redact(t, people);
    const zones = [{ id: "z1", label: "Tobias corner" }];
    const tables = [{ id: "t1", label: "Tobias table" }];
    expect(briefRulesFrom([["nearZone", "G1 corner:G1"]], { G1: "g1" }, zones, tables, clean)).toEqual([{ kind: "nearZone", zoneId: "z1", guestIds: ["g1"] }]);
    expect(briefRulesFrom([["onTables", "G1:G1 table::0:8"]], { G1: "g1" }, zones, tables, clean)).toEqual([{ kind: "onTables", guestIds: ["g1"], tableIds: ["t1"], weight: 8 }]);
  });

  it("matches labels with the codes the answer was asked with, even after an earlier guest is deleted", () => {
    const guest = (id: string, firstName: string) => ({ id, firstName, lastName: "Okafor", rsvpStatus: "confirmed", assignedTableId: null });
    const zone = (id: string, label: string) => ({ id, label });
    const raw = {
      ...emptyKnotwork(),
      guests: { a: guest("a", "Ann"), t: guest("t", "Tobias"), c: guest("c", "Cal") },
      seating: { tables: {}, zones: { z1: zone("z1", "Tobias corner"), z2: zone("z2", "Cal corner") } },
    };
    const asked = assistantContext(migrate(raw), raw, "2027-01-01"); // Ann G1, Tobias G2, Cal G3
    const { a: _gone, ...rest } = raw.guests;
    const later = migrate({ ...raw, guests: rest }); // now Tobias G1, Cal G2
    const zones = Object.values(raw.seating.zones);
    const clean = (t: string) => redact(t, peopleAsAsked(later, asked.names, asked.ids));
    expect(briefRulesFrom([["nearZone", "G2 corner:G3"]], asked.ids, zones, [], clean)).toEqual([{ kind: "nearZone", zoneId: "z1", guestIds: ["c"] }]);
  });

  it("refuses a rule naming a helper or supplier code, which is not a guest", () => {
    const withHelper = { ...facts, codes: new Set(["G1", "P1", "S1"]) };
    expect([...briefProblems({ say, rules: [rule({ guests: ["P1"] }), rule({ guests: ["S1"] })] }, withHelper).keys()]).toEqual([0, 1]);
  });

  it("weighted rules about tables and sets of guests come back as ids, with their weights", () => {
    const withTwo = { ...facts, codes: new Set(["G1", "G2", "G3"]) };
    const reply = briefReply({ say, rules: [
      rule({ kind: "onTables", tables: ["Table 1", "Table 2"], guests: ["G1", "G2"], weight: 8 }),
      rule({ kind: "sameTable", guests: ["G1", "G2"], weight: 6 }),
      rule({ kind: "farApart", guests: ["G1"], others: ["G3"], weight: 9 }),
    ] }, withTwo);
    const tables = [{ id: "t1", label: "Table 1" }, { id: "t2", label: "Table 2" }];
    expect(briefRulesFrom(offerIn(reply)!.pins, { G1: "g1", G2: "g2", G3: "g3" }, [], tables, (t) => t)).toEqual([
      { kind: "onTables", guestIds: ["g1", "g2"], tableIds: ["t1", "t2"], weight: 8 },
      { kind: "sameTable", guestIds: ["g1", "g2"], weight: 6 },
      { kind: "farApart", guestIds: ["g1"], otherIds: ["g3"], weight: 9 },
    ]);
  });

  it("every weighted kind comes back as ids with its weight, tables and limit", () => {
    const withMore = { ...facts, codes: new Set(["G1", "G2", "G3"]) };
    const tables = [{ id: "t1", label: "Table 1" }, { id: "t2", label: "Table 2" }];
    const ids = { G1: "g1", G2: "g2", G3: "g3" };
    const two = ["G1", "G2"];
    const drafted = [
      rule({ kind: "notOnTables", tables: ["Table 2"], guests: two, weight: 7 }),
      rule({ kind: "nearTables", tables: ["Table 1"], guests: ["G3"], weight: 4 }),
      rule({ kind: "spreadOut", guests: two, weight: 3 }),
      rule({ kind: "nearEachOther", guests: two, weight: 6 }),
      rule({ kind: "nearTopTable", guests: ["G3"], weight: 8 }),
      rule({ kind: "awayFromTopTable", guests: ["G3"], weight: 2 }),
      rule({ kind: "maxPerTable", guests: ["G1", "G2", "G3"], max: 2, weight: 9 }),
    ];
    expect([...briefProblems({ say, rules: drafted }, withMore).keys()]).toEqual([]);
    const reply = briefReply({ say, rules: drafted }, withMore);
    expect(briefRulesFrom(offerIn(reply)!.pins, ids, [], tables, (t) => t)).toEqual([
      { kind: "notOnTables", guestIds: ["g1", "g2"], tableIds: ["t2"], weight: 7 },
      { kind: "nearTables", guestIds: ["g3"], tableIds: ["t1"], weight: 4 },
      { kind: "spreadOut", guestIds: ["g1", "g2"], weight: 3 },
      { kind: "nearEachOther", guestIds: ["g1", "g2"], weight: 6 },
      { kind: "nearTopTable", guestIds: ["g3"], weight: 8 },
      { kind: "awayFromTopTable", guestIds: ["g3"], weight: 2 },
      { kind: "maxPerTable", guestIds: ["g1", "g2", "g3"], max: 2, weight: 9 },
    ]);
  });

  it("refuses a limit that is not a whole number of at least 1", () => {
    expect([...briefProblems({ say, rules: [rule({ kind: "maxPerTable", guests: ["G1"], max: 0 }), rule({ kind: "spreadOut", guests: ["G1"] })] }, facts).keys()]).toEqual([0, 1]);
  });

  it("checks the weight, the tables and the other side of a farApart", () => {
    const draft: BriefDraft = { say, rules: [rule({ kind: "onTables", tables: ["Table 9"], weight: 5 }), rule({ kind: "farApart", others: [] }), rule({ kind: "sameTable", guests: ["G1"] }), rule({ kind: "onTables", tables: ["Table 1"], weight: 11 })] };
    expect([...briefProblems(draft, facts).keys()]).toEqual([0, 1, 2, 3]);
  });

  it("offers nothing when every rule fails its check", () => {
    expect(briefReply({ say, rules: [rule({ guests: ["G9"] })] }, facts)).toMatch(/could not get/);
  });
});

describe("jobs for the day", () => {
  const facts = { ...FACTS, day: [{ time: "13:30–14:15", what: "Ceremony" }] };

  it("offers the jobs that check out, sending back a block not on the day and contact details", () => {
    const draft = { say: "A few.", jobs: [{ block: "Ceremony", job: "Look after the rings" }, { block: "Fireworks", job: "Light them" }, { block: "Ceremony", job: "Text 07700 900123" }] };
    expect([...jobProblems(draft, facts).keys()]).toEqual([1, 2]);
    expect(offerIn(jobsReply(draft, facts))).toEqual({ id: "add-jobs", pins: [["Ceremony", "Look after the rings"]] });
  });

  it("offers nothing when every job fails its check", () => {
    expect(offerIn(jobsReply({ say: "Added.", jobs: [{ block: "Fireworks", job: "Light them" }] }, facts))).toBeNull();
  });
});

describe("later kinds of seating wish", () => {
  const draft: BriefDraft = { say: "", rules: [{ kind: "eachFamily", mode: "", zone: "", guests: [], tables: [], others: [], max: 0, weight: 5 }] };
  const facts = { today: "2027-01-02", date: "", day: [], zones: [], tables: [], codes: new Set<string>() } as unknown as Parameters<typeof briefProblems>[1];

  it("are drafted only with the new seating on", () => {
    expect(briefProblems(draft, facts).size).toBe(1);
    expect(briefProblems(draft, facts, true).size).toBe(0);
    expect(briefRulesFrom([["eachFamily", ":::0:5"]], {}, [], [], (t) => t)).toEqual([{ kind: "eachFamily", guestIds: [], weight: 5 }]);
  });
});
