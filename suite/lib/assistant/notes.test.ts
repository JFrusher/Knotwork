import { describe, expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { cannotKeep, readNotes, toRemember, withNote, withoutNote } from "./notes";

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
