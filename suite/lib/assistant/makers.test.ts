import { describe, expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { offerIn, planAction, type Steer } from "./actions";
import { momentsReply, quoteProblems, quoteReply } from "./drafts";
import { dayPlaces, readBar, readBoxes, readCrew, readTimeline } from "@/lib/model/slices";
import { saveBrief } from "./makers";
import type { NewRule } from "@/lib/seating/brief";

/** Apply a write plan and read the result back, as the store would. */
function applied(id: Parameters<typeof planAction>[0], raw: Record<string, unknown>, steer: Steer = {}) {
  const plan = planAction(id, migrate(raw), steer);
  if (!plan || plan.kind !== "write") throw new Error(`no write plan for ${id}`);
  return { plan, doc: migrate({ ...raw, ...Object.fromEntries(plan.slices(raw)) }) };
}

const block = (id: string, label: string, anchorMin: number, durationMin: number, location = "") => ({
  id,
  label,
  anchorMin,
  durationMin,
  location,
  lane: "Main day",
});
const DAY = {
  lanes: ["Main day"],
  blocks: [
    block("b1", "Ceremony", 780, 45, "Orangery"),
    block("b2", "Drinks reception", 825, 90, "Lawn"),
    block("b3", "Speeches", 915, 30, "Great hall"),
    block("b4", "Wedding breakfast", 945, 120, "Great hall"),
    block("b5", "First dance", 1200, 10, "Great hall"),
    block("b6", "Carriages", 1410, 0, "Great hall"),
  ],
};

describe("moments for the Timeline", () => {
  it("adds what Charis drafted as blocks at their times, each running to the next, and leaves out what is there", () => {
    const raw = { ...emptyKnotwork(), timeline: DAY } as Record<string, unknown>;
    const { plan, doc } = applied("add-moments", raw, {
      moments: [
        ["14:15", "Family photos"],
        ["13:55", "Confetti"],
        ["13:00", "ceremony"],
        ["9am", "Breakfast"],
      ],
    });
    expect(plan.steps.map((s) => [s.name, s.to])).toEqual([
      ["Confetti", "13:55"],
      ["Family photos", "14:15"],
    ]);
    const added = readTimeline(doc).blocks.filter((b) => b.label === "Confetti" || b.label === "Family photos");
    expect(added.map((b) => [b.label, b.anchorMin, b.durationMin])).toEqual([
      ["Confetti", 835, 20],
      ["Family photos", 855, 30],
    ]);
    // Published with the timeline, so the rest of the suite sees them at once.
    expect([...dayPlaces(doc).values()].map((p) => p.label)).toContain("Family photos");
  });

  it("is offered from a checked draft, and nothing is offered when every moment fails its check", () => {
    const facts = { today: "2027-01-01", date: "2027-06-12", codes: new Set<string>(), day: [], zones: [], tables: [] };
    const reply = momentsReply({ say: "Here you are.", moments: [{ time: "14:15", what: "Family photos" }, { time: "25:00", what: "Late" }] }, facts);
    expect(offerIn(reply)).toEqual({ id: "add-moments", pins: [["14:15", "Family photos"]] });
    expect(momentsReply({ say: "Which moments?", moments: [] }, facts)).toBe("Which moments?");
  });
});

describe("the drinks calculator", () => {
  it("follows the guest list again and finds the reception and the evening on the Timeline", () => {
    const raw = {
      ...emptyKnotwork(),
      timeline: DAY,
      guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed" }, b: { id: "b", firstName: "Bo", rsvpStatus: "declined" } },
      bar: { people: 80 },
    } as Record<string, unknown>;
    const { plan, doc } = applied("fill-bar", raw);
    expect(plan.steps.map((s) => s.key)).toEqual(["people", "reception", "evening"]);
    const bar = readBar(doc);
    expect(bar.people).toBeNull();
    expect(bar.spans).toEqual({ reception: { from: "b2", to: "b3" }, evening: { from: "b5", to: "b6" } });
    // Once it is filled in there is nothing left to offer.
    expect(planAction("fill-bar", doc)).toBeNull();
  });
});

describe("boxes for the day", () => {
  it("makes one box per place, set to its first moment, with what happens there", () => {
    const raw = {
      ...emptyKnotwork(),
      timeline: DAY,
      seating: { tables: { t1: { id: "t1", label: "1", capacity: 8 }, t2: { id: "t2", label: "2", capacity: 8 } } },
      boxes: { boxes: [{ id: "x", number: 1, name: "Lawn", items: [], blockId: null, personIds: [], notes: "" }] },
    } as Record<string, unknown>;
    const { plan, doc } = applied("seed-boxes", raw);
    // The Lawn already has a box.
    expect(plan.steps.map((s) => s.key)).toEqual(["Orangery", "Great hall"]);
    const made = readBoxes(doc).boxes.slice(1);
    expect(made.map((box) => [box.number, box.name, box.blockId])).toEqual([
      [2, "Orangery", "b1"],
      [3, "Great hall", "b3"],
    ]);
    expect(made[0]!.items.map((i) => i.label)).toContain("The rings");
    expect(made[1]!.items.map((i) => i.label)).toContain("Table numbers, 1 to 2");
    expect(planAction("seed-boxes", doc)).toBeNull();
  });
});

describe("a supplier's quote, into Money", () => {
  const team = (id: string, name: string, cost: number | null = null) => ({ id, name, cost, deposit: null, depositPaidOn: "", balanceDueOn: "", balancePaidOn: "" });
  const raw = () => ({ ...emptyKnotwork(), crew: { teams: [team("t1", "Florist"), team("t2", "Photographer", 1200), team("t3", "Ushers")] } });
  const draft = { say: "The deposit is not refundable.", supplier: "florist", cost: "1850", deposit: "400", balanceDue: "2027-05-01" };

  it("checks the figures before offering them", () => {
    expect(quoteProblems(draft)).toEqual([]);
    expect(quoteProblems({ ...draft, cost: "£1,850" })).toHaveLength(1);
    expect(quoteProblems({ ...draft, deposit: "2000" })).toHaveLength(1);
    expect(quoteProblems({ ...draft, balanceDue: "2027-02-30" })).toHaveLength(1);
    expect(quoteProblems({ ...draft, supplier: "" })).toHaveLength(1);
    // No quote yet: she only talks, and offers nothing.
    expect(quoteProblems({ say: "Paste it?", supplier: "", cost: "", deposit: "", balanceDue: "" })).toEqual([]);
    expect(offerIn(quoteReply({ say: "Paste it?", supplier: "", cost: "", deposit: "", balanceDue: "" }))).toBeNull();
  });

  it("puts the cost, deposit and balance date on the named supplier only", () => {
    const offer = offerIn(quoteReply(draft))!;
    expect(offer.id).toBe("read-quote");
    const { plan, doc } = applied("read-quote", raw(), { quote: Object.fromEntries(offer.pins) });
    expect(plan.steps.map((step) => step.key)).toEqual(["cost", "deposit", "due"]);
    const [florist, photographer] = readCrew(doc).teams;
    expect(florist).toMatchObject({ cost: 1850, deposit: 400, balanceDueOn: "2027-05-01" });
    expect(photographer).toMatchObject({ cost: 1200, deposit: null });
  });

  it("takes a team's id, and offers nothing for a supplier it cannot tell", () => {
    expect(applied("read-quote", raw(), { quote: { supplier: "t2", cost: "1500" } }).doc.crew).toMatchObject({ teams: [{ cost: null }, { cost: 1500 }, { cost: null }] });
    expect(planAction("read-quote", migrate(raw()), { quote: { supplier: "Caterer", cost: "900" } })).toBeNull();
    expect(planAction("read-quote", migrate(raw()), { quote: { supplier: "er", cost: "900" } })).toBeNull();
  });

  it("leaves out what the person unticked", () => {
    const { doc } = applied("read-quote", raw(), { quote: { supplier: "t1", cost: "1850", deposit: "400" }, leave: ["deposit"] });
    expect(readCrew(doc).teams[0]).toMatchObject({ cost: 1850, deposit: null });
  });
});

describe("saving seating wishes", () => {
  const doc = migrate({ ...emptyKnotwork(), guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed" } }, seating: { tables: {}, zones: { z: { id: "z", label: "Door", x: 0, y: 0, width: 10, height: 10, colour: "" } } } });
  const wishes: NewRule[] = [{ kind: "topTable", guestIds: ["a"] }, { kind: "kids", mode: "with-parents" }, { kind: "nearZone", zoneId: "z", guestIds: ["a"] }];

  it("shows each wish by name, writes them to the brief, and leaves out one left unticked", () => {
    const plan = saveBrief(doc, [...wishes], new Set(["1"]))!;
    expect(plan.steps.map((s) => [s.name, s.to])).toEqual([["Ann", "the top table"], ["Ann", "near Door"]]);
    if (plan.kind !== "write") throw new Error("not a write");
    const [[slice, value]] = plan.slices({});
    expect(slice).toBe("seatingBrief");
    expect((value as { rules: unknown[] }).rules).toHaveLength(2);
  });

  it("leaves out a wish the plan already has", () => {
    const once = saveBrief(doc, [...wishes], new Set())!;
    if (once.kind !== "write") throw new Error("not a write");
    const [[, stored]] = once.slices({});
    const again = migrate({ ...emptyKnotwork(), seating: { tables: {} }, seatingBrief: stored });
    expect(saveBrief(again, [...wishes], new Set())).toBeNull();
  });

  it("lets a later wish bring back an earlier mode, and leaves out only the one in force", () => {
    const withModes = (...rules: Array<{ kind: string; mode: string; by: string }>) => migrate({ ...emptyKnotwork(), seating: { tables: {} }, seatingBrief: { rules } });
    const after = withModes({ kind: "sides", mode: "keep", by: "wishes" }, { kind: "sides", mode: "mix", by: "wishes" });
    expect(saveBrief(after, [{ kind: "sides", mode: "mix" }], new Set())).toBeNull();
    expect(saveBrief(after, [{ kind: "sides", mode: "keep" }], new Set())).not.toBeNull();
  });
});

describe("jobs for the day", () => {
  const raw = { ...emptyKnotwork(), timeline: DAY } as Record<string, unknown>;

  it("adds each drafted job to its block with nobody on it, leaving out unknown blocks, repeats and ones the person unticked", () => {
    const steer: Steer = {
      jobs: [
        ["ceremony", "Hand out the order of service"],
        ["Ceremony", "Look after the rings"],
        ["Ceremony", "look after the rings"],
        ["Moonbase", "Water the plants"],
      ],
    };
    const { plan, doc } = applied("add-jobs", raw, steer);
    expect(plan.steps.map((s) => [s.name, s.to])).toEqual([
      ["Hand out the order of service", "Ceremony"],
      ["Look after the rings", "Ceremony"],
    ]);
    const jobs = readCrew(doc).jobs;
    expect(jobs.map((j) => [j.label, j.blockId, j.personIds])).toEqual([
      ["Hand out the order of service", "b1", []],
      ["Look after the rings", "b1", []],
    ]);

    const left = planAction("add-jobs", migrate(raw), { ...steer, leave: ["Ceremony>Look after the rings"] });
    expect(left?.steps.map((s) => s.name)).toEqual(["Hand out the order of service"]);
    // Offered again once they are there: nothing new.
    expect(planAction("add-jobs", doc, steer)).toBeNull();
  });
});
