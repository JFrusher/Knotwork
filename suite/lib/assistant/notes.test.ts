import { describe, expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { broken, cannotKeep, readNotes, ruleIn, toRemember, withNote, withoutNote, withRule, withoutRule } from "./notes";
import { matcher } from "./mentions";

describe("something to remember", () => {
  it.each([
    ["Remember that Mum and Dad must sit apart.", "Mum and Dad must sit apart"],
    ["please remember Sam hates speeches", "Sam hates speeches"],
    ["Charis, don't forget: no confetti in the church", "No confetti in the church"],
    ["note that the band needs a meal", "The band needs a meal"],
  ])("hears %s", (said, kept) => {
    expect(toRemember(said)).toBe(kept);
  });

  it.each(["Do you remember who is vegan?", "Who's on the top table?", "remember"])("leaves %s as a question for her", (said) => {
    expect(toRemember(said)).toBeNull();
  });

  it("keeps no contact details, nothing long, and no more than it can carry", () => {
    expect(cannotKeep("Mum's email is mum@example.com", [])).toContain("an email address");
    expect(cannotKeep("x".repeat(241), [])).toContain("under 240");
    expect(cannotKeep("fine", Array.from({ length: 30 }, (_, i) => ({ id: `${i}`, text: "x" })))).toContain("Forget one first");
    expect(cannotKeep("Sam hates speeches", [])).toBeNull();
  });

  it("adds and forgets a note in the wedding, keeping the rest of the slice", () => {
    const added = withNote({ other: 1 }, "Sam hates speeches");
    const doc = migrate({ ...emptyKnotwork(), charis: added });
    const [note] = readNotes(doc);
    expect(note!.text).toBe("Sam hates speeches");
    expect(withoutNote(added, note!.id)).toEqual({ other: 1, notes: [] });
  });
});

describe("a note that is a seating rule", () => {
  const people = matcher([
    { code: "G1", full: "Tobias Okafor", first: "Tobias", last: "Okafor" },
    { code: "G2", full: "Helen Morgan", first: "Helen", last: "Morgan" },
    { code: "G3", full: "Helen Price", first: "Helen", last: "Price" },
  ]);
  const ids = { G1: "tobias", G2: "helen-m", G3: "helen-p" };
  const rule = (text: string) => ruleIn(text, people, ids, []);

  it.each([
    ["Keep Tobias Okafor and Helen Morgan apart", "apart"],
    ["Tobias Okafor can't sit with Helen Morgan", "apart"],
    ["Tobias Okafor can’t sit with Helen Morgan", "apart"],
    ["Never seat Tobias near Helen Morgan", "apart"],
    ["Seat Tobias with Helen Morgan", "together"],
    ["Tobias and Helen Morgan together, please", "together"],
  ])("hears %s as %s", (text, kind) => {
    expect(rule(text)).toEqual({ kind, guestIds: ["tobias", "helen-m"] });
  });

  it.each([
    "Keep Tobias away from the bar", // one guest
    "Keep Tobias and Helen apart", // which Helen?
    "Tobias and Helen Morgan are old friends", // no rule in it
  ])("leaves %s as a note", (text) => {
    expect(rule(text)).toBeNull();
  });

  it("knows which Helen when the person picked her", () => {
    expect(ruleIn("Keep Tobias and Helen apart", people, ids, [], { helen: "G3" })).toEqual({ kind: "apart", guestIds: ["tobias", "helen-p"] });
  });

  it("makes one rule to a pair, as the seating plan does", () => {
    expect(ruleIn("Keep Tobias and Helen Morgan apart", people, ids, [{ id: "c", kind: "together", guestIds: ["helen-m", "tobias"], note: "" }])).toBeNull();
  });

  it("is kept with the seating plan's rules, and says when a move breaks it", () => {
    const guest = (id: string, table: string | null) => ({ id, firstName: id, lastName: "", rsvpStatus: "confirmed", assignedTableId: table });
    const seating = withRule({ tables: { t1: { id: "t1", label: "Table 1", capacity: 8 }, t2: { id: "t2", label: "Table 2", capacity: 8 } } }, { kind: "apart", guestIds: ["a", "b"] }, "rule-1", "Keep A and B apart");
    const charis = { notes: [{ id: "n1", text: "Keep A and B apart", rule: "rule-1" }] };
    const at = (b: string) => migrate({ ...emptyKnotwork(), charis, seating, guests: { a: guest("a", "t1"), b: guest("b", b) } });
    expect(broken(at("t2"))).toEqual([]);
    expect(broken(at("t1"))).toEqual([{ note: charis.notes[0], where: "They're both at Table 1 now." }]);
    expect(withoutRule(seating, "rule-1")["constraints"]).toEqual([]);
  });
});
