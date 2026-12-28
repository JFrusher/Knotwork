import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { walkingOrder } from "@/lib/binder/binder";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { TOOLS } from "@/lib/tools";
import { withTool } from "@/lib/model/toolbox";
import { assistantContext, reveal } from "./context";
import { redact } from "./mentions";
import { contactDetails } from "./guard";

/** A wedding with personal data in every place it can be. None of it may reach the model. */
const SECRETS = [
  "Charis", "Smith", "Granny Jo", "charis@example.com", "07700 900123", "coeliac, carries an EpiPen",
  "sister of the bride", "Tobias", "Okafor", "bob@helper.test", "+44 20 7946 0958", "knows where the keys are",
  "Alex & Sam", "Alex", "Sam", "SW1A 1AA", "argue",
];

const full = {
  ...emptyKnotwork(),
  tools: { shown: TOOLS.map((tool) => tool.id) },
  event: { date: "2027-06-12", coupleNames: "Alex & Sam", partners: ["Alex", "Sam"], venueName: "The Old Barn" },
  guests: {
    g1: {
      id: "g1", firstName: "Charis", lastName: "Smith", knownAs: "Granny Jo", email: "charis@example.com",
      phone: "07700 900123", address: "1 Lane, SW1A 1AA", rsvpStatus: "confirmed", dietary: "gluten-free",
      dietaryRaw: "coeliac, carries an EpiPen", notes: "sister of the bride", tags: ["sister of the bride"],
      assignedTableId: null,
    },
    g2: { id: "g2", firstName: "Tobias", lastName: "Okafor", plusOneOf: "g1", assignedTableId: "t1", dietary: "vegan" },
  },
  seating: {
    tables: { t1: { id: "t1", label: "Table 1", capacity: 8 } },
    constraints: [{ id: "c1", kind: "apart", guestIds: ["g1", "g2"], note: "Granny Jo and Tobias Okafor argue" }],
  },
  crew: {
    people: [{ id: "p1", name: "Bob", phone: "+44 20 7946 0958", email: "bob@helper.test", notes: "knows where the keys are" }],
    teams: [{ id: "s1", name: "Okafor Flowers", phone: "07700 900456", email: "hello@okafor.test", notes: "", cost: 900, deposit: 100, depositPaidOn: "", balanceDueOn: "2027-05-01", balancePaidOn: "", confirmedOn: "" }],
    jobs: [{ id: "j1", blockId: null, label: "Ring Granny Jo about the cake", notes: "", teamId: null, personIds: [], status: "todo", dueOn: "2026-12-01" }],
    budget: 5000,
  },
  charis: { notes: [{ id: "n1", text: "Keep Tobias Okafor away from the bar" }] },
};

const context = assistantContext(migrate(full), full, "2027-01-01");
const sent = JSON.stringify(context.wedding);

describe("what the assistant is told", () => {
  it.each(SECRETS)("never includes %s", (secret) => {
    expect(sent).not.toContain(secret);
  });

  it("sends what she was asked to remember, with people as codes", () => {
    expect(context.wedding.notes).toEqual(["Keep G2 away from the bar"]);
  });

  it("passes the server's contact-detail check", () => {
    expect(contactDetails(sent)).toBeNull();
  });

  it("swaps names in messages it builds for codes", () => {
    // "Charis Smith has no table yet." from readiness(). The constraint's note is left out.
    expect(context.wedding.todo.map((item) => item.message)).toContain("G1 has no table yet.");
    expect(context.wedding.constraints[0]).toEqual({ kind: "apart", guests: ["G1", "G2"] });
  });

  it("describes the seating plan with codes, and a group named for a guest is redacted", () => {
    const doc = { ...full, seating: { ...full.seating, groups: { gr: { id: "gr", name: "Tobias Okafor's cousins" } } }, guests: { ...full.guests, g2: { ...full.guests.g2, groupId: "gr" } } };
    const plan = assistantContext(migrate(doc), doc, "2027-01-01").wedding.plan;
    expect(plan.unplaced).toEqual(["G1"]);
    expect(JSON.stringify(plan)).not.toMatch(/Tobias|Okafor/);
  });

  it("gives each guest row every need, so she can say who has the second one", () => {
    const doc = { ...emptyKnotwork(), guests: { a: { id: "a", firstName: "Ann", dietary: "vegan", dietaryRaw: "vegan, nut allergy" } } };
    const { wedding } = assistantContext(migrate(doc), doc, "2027-01-01");
    expect(wedding.guests.rows[0]![2]).toBe("vegan + nut-allergy");
  });

  it("keeps what planning needs", () => {
    expect(context.wedding.guests.rows[1]).toEqual(["G2", "pending", "vegan", "", "Table 1", null, "G1", null, null]);
    expect(context.wedding.guests.rows[0]![2]).toBe("gluten-free");
    expect(context.wedding.counts).toMatchObject({ guests: 2, yes: 1, waiting: 1, seated: 1, dietary: { "gluten-free": 1, vegan: 1 }, dietaryYes: { "gluten-free": 1 } });
    expect(context.wedding.daysUntil).toBe(162);
  });

  it("counts the reply link's answers, per event, without a name in them", () => {
    const doc = {
      ...full,
      guests: { ...full.guests, g1: { ...full.guests.g1, rsvpAt: "2026-12-21T10:00:00Z", rsvpEvents: { cer: "yes" } } },
      rsvp: { links: { l: { scope: { kind: "all" }, closesAt: null } }, events: [{ id: "cer", name: "Ceremony" }] },
    };
    expect(assistantContext(migrate(doc), doc, "2027-01-01").wedding.counts.rsvp).toEqual({ links: 1, answeredOnline: 1, events: [{ name: "Ceremony", yes: 1, no: 0 }] });
  });

  it("tells her who the helpers are and which boxes have nobody bringing them", () => {
    const doc = { ...full, boxes: { boxes: [{ id: "b1", number: 1, name: "Lawn", items: [{ id: "i1", label: "Place cards", quantity: 1, packed: false }, { id: "i2", label: "Tobias Okafor's speech", quantity: 1, packed: false }], blockId: null, personIds: [], notes: "" }, { id: "b2", number: 2, name: "", items: [], blockId: null, personIds: ["p1"], notes: "" }] } };
    const { helpers, boxes } = assistantContext(migrate(doc), doc, "2027-01-01").wedding;
    expect(helpers).toEqual(["P1"]);
    // What is packed goes too, so "where are the place cards?" can be answered; names in it are codes.
    expect(boxes).toEqual([
      { number: 1, name: "Lawn", where: null, bringers: [], items: ["Place cards", "G2's speech"] },
      { number: 2, name: "", where: null, bringers: ["P1"], items: [] },
    ]);
  });

  it("tells her the walking order by group, cue and music, never by who walks", () => {
    const example = JSON.parse(readFileSync(join(process.cwd(), "public", "fixtures", "example-wedding.knotwork.json"), "utf8"));
    const { wedding, names } = assistantContext(migrate(example), example, "2028-05-01");
    expect(wedding.ceremony[0]).toMatchObject({ cue: "In place before the music starts", song: null });
    expect(wedding.ceremony[1]!.song).toBe("Air on the G String — J. S. Bach");
    // Groups named for a person ("Eleanor's mother + father") carry codes, as everywhere else.
    expect(walkingOrder(migrate(example))!.groups.flatMap((group) => group.names).length).toBeGreaterThan(0);
    for (const name of Object.values(names)) expect(JSON.stringify(wedding.ceremony)).not.toContain(name);
  });

  it("gives a team with no money agreed a code too, so its card can be shown", () => {
    const doc = { ...full, crew: { ...full.crew, teams: [...full.crew.teams, { id: "t-free", name: "Friend With Speakers", tag: "dj", phone: "", email: "", notes: "" }] } };
    const { wedding, ids } = assistantContext(migrate(doc), doc, "2027-01-01");
    const free = wedding.money.suppliers.at(-1)!;
    expect(free.trade).toBe("dj");
    expect(ids[free.code]).toBe("t-free");
  });

  it("gives suppliers codes, and keeps names out of tasks", () => {
    expect(context.wedding.money.toPay.map((payment) => payment.supplier)).toEqual(["S1", "S1"]);
    expect(reveal("Pay S1", context.names)).toBe("Pay Okafor Flowers");
    // Who can be shown a card: a code and a trade, never a name, number or address.
    expect(context.wedding.money.suppliers.map((supplier) => supplier.code)).toEqual(["S1"]);
    expect(JSON.stringify(context.wedding.money.suppliers)).not.toMatch(/Okafor|@|\d{6}/);
    expect(context.wedding.checklist.overdue).toEqual([{ task: "Ring G1 about the cake", who: [], due: "2026-12-01" }]);
  });

  it("gives a supplier named for a person their code wherever the name is written", () => {
    const team = { ...full.crew.teams[0]!, name: "Eleanor Vane Photography", balanceDueOn: "2027-04-28" };
    const doc = { ...full, crew: { ...full.crew, teams: [team] } };
    // Four days before the balance falls due, so the to-do list names the supplier.
    const due = assistantContext(migrate(doc), doc, "2027-04-24");
    expect(due.wedding.todo.map((item) => item.message)).toContain("S1’s balance of £800 is due on 28 April 2027.");
    expect(JSON.stringify(due.wedding)).not.toContain("Vane");
    expect(redact("Has Eleanor Vane Photography sent the contract?", due.people)).toBe("Has S1 sent the contract?");
  });

  it("swaps names in what the person types, too", () => {
    expect(redact("Where is granny jo sitting, and Tobias Okafor?", context.people)).toBe("Where is G1 sitting, and G2?");
  });

  it("gives the couple codes of their own when they are not on the guest list, and says who they are", () => {
    expect(context.wedding.couple).toEqual(["C1", "C2"]);
    expect(redact("Alex wants Sam's gran near us", context.people)).toBe("C1 wants C2's gran near us");
    expect(reveal("C1 and C2", context.names)).toBe("Alex and Sam");
  });

  it("waits for a streaming code to finish arriving", () => {
    expect(reveal("Ask G1", context.names, true)).toBe("Ask G1");
    expect(reveal("Ask G1.", context.names, true)).toBe("Ask Charis Smith.");
  });

  it("gives the browser the key back to the names", () => {
    expect(reveal("Seat G1 away from G2; ask P1.", context.names)).toBe("Seat Charis Smith away from Tobias Okafor; ask Bob.");
  });
});

it("says who has each task and job, what a job is linked to, and who is in each photo, in codes", () => {
  const raw = {
    ...emptyKnotwork(),
    guests: { a: { id: "a", firstName: "Ann", lastName: "Lee", rsvpStatus: "confirmed" } },
    timeline: { blocks: [{ id: "bl1", label: "Ceremony", startMin: 780, durationMin: 30 }] },
    crew: {
      teams: [{ id: "t1", name: "Bloom Florals", tag: "florist", phone: "07700 900123" }],
      people: [{ id: "p1", name: "Jo Baker" }],
      jobs: [
        { id: "k1", blockId: null, label: "Order the cake", personIds: ["p1"], status: "todo", dueOn: "" },
        {
          id: "k2", blockId: "bl1", label: "Buttonholes", teamId: "t1", personIds: [], status: "todo",
          links: { with: [{ kind: "team", ref: "t1" }], at: [{ kind: "text", ref: "Ring 07700 900456" }], nextTo: [], also: [{ kind: "guest", ref: "a" }] },
        },
      ],
    },
    shots: { sections: [{ id: "s1", name: "Family", shots: [{ id: "sh1", label: "Ann and us", members: [{ kind: "guest", ref: "a" }], notes: "" }] }] },
  };
  const { wedding, ids } = assistantContext(migrate(raw), raw, "2027-01-01", "12:00", new Set(["sh1"]));
  expect(wedding.checklist.undated).toEqual([{ task: "Order the cake", who: ["P1"] }]);
  expect(wedding.day[0]!.jobs).toEqual([{ code: "J1", job: "Buttonholes", who: ["S1"], links: "with S1; at Ring (removed); also G1" }]);
  expect(wedding.photos).toEqual([{ photo: "G1 and us", who: ["G1"], done: true }]);
  expect(ids.J1).toBe("k2");
});

it("never names an unnamed photo from its people in a job's links, and drops it with Group shots", () => {
  const raw = {
    ...emptyKnotwork(),
    crew: { teams: [], people: [], jobs: [{ id: "k1", blockId: null, label: "Gather them", personIds: [], status: "todo", dueOn: "", links: { with: [], at: [], nextTo: [], also: [{ kind: "shot", ref: "sh1" }] } }] },
    shots: { sections: [{ id: "s1", name: "Family", shots: [{ id: "sh1", label: "", members: [{ kind: "name", name: "Morgan Vale" }], notes: "" }] }] },
  };
  const links = (doc: Record<string, unknown>) => assistantContext(migrate(doc), doc, "2027-01-01").wedding.checklist.undated[0]!.links;
  expect(links(raw)).toBe("also unnamed");
  expect(links({ ...raw, tools: withTool(raw, "group-shots", false) })).toBeUndefined();
});
