import { describe, expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { offerIn, planAction, type Steer } from "./actions";
import { momentsReply } from "./drafts";
import { dayPlaces, readBar, readBoxes, readTimeline } from "@/lib/model/slices";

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
    const facts = { today: "2027-01-01", date: "2027-06-12", codes: new Set<string>() };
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
