import { describe, expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { answerQuestion, emptySeatingBrief, readSeatingBrief, resetAnswers } from "./brief";

const docWith = (seatingBrief: unknown) => migrate({ seatingBrief });

describe("reading the seating brief", () => {
  it("reads an empty document as an empty brief", () => {
    expect(readSeatingBrief(migrate({}))).toEqual(emptySeatingBrief());
  });

  it("drops junk rather than throwing", () => {
    const brief = readSeatingBrief(docWith({ pins: { g1: 5, g2: "t1" }, rules: [{ kind: "nope" }, "x", { kind: "sides", mode: "mix", by: "sides" }], emphasis: "zzz", answers: { a: 1, b: "c" } }));
    expect(brief.pins).toEqual({ g2: "t1" });
    expect(brief.rules).toEqual([{ kind: "sides", mode: "mix", by: "sides" }]);
    expect(brief.emphasis).toBe("families-tight");
    expect(brief.answers).toEqual({ b: "c" });
  });

  it("round-trips a valid brief", () => {
    const valid = {
      answers: { kids: "with-parents" },
      rules: [
        { kind: "kids", mode: "with-parents", by: "kids" },
        { kind: "nearZone", zoneId: "z1", guestIds: ["g1"], by: "access" },
      ],
      emphasis: "mix-sides",
      pins: { g1: "t1" },
      skipped: true,
    };
    expect(readSeatingBrief(docWith(valid))).toEqual(valid);
  });

  it("returns the same object for the same document", () => {
    const doc = docWith({ pins: { g1: "t1" } });
    expect(readSeatingBrief(doc)).toBe(readSeatingBrief(doc));
  });
});

describe("answering a question", () => {
  it("replaces that question's rules and keeps another question's", () => {
    let brief = answerQuestion(emptySeatingBrief(), "kids", "kids-table", [{ kind: "kids", mode: "kids-table" }]);
    brief = answerQuestion(brief, "sides", "mix", [{ kind: "sides", mode: "mix" }]);
    brief = answerQuestion(brief, "kids", "with-parents", [{ kind: "kids", mode: "with-parents" }]);
    expect(brief.rules).toEqual([
      { kind: "sides", mode: "mix", by: "sides" },
      { kind: "kids", mode: "with-parents", by: "kids" },
    ]);
    expect(brief.answers).toEqual({ kids: "with-parents", sides: "mix" });
  });

  it("sets the emphasis from the emphasis question", () => {
    expect(answerQuestion(emptySeatingBrief(), "emphasis", "even-tables", []).emphasis).toBe("even-tables");
  });

  it("does not change the brief it was given", () => {
    const before = emptySeatingBrief();
    answerQuestion(before, "kids", "either", [{ kind: "kids", mode: "either" }]);
    expect(before).toEqual(emptySeatingBrief());
  });
});

describe("resetting answers", () => {
  it("forgets the questions' answers and rules, keeps wishes and pins, and lets the questions be asked again", () => {
    const stored = { answers: { kids: "either" }, skipped: true, pins: { g1: "t1" }, emphasis: "even-tables", rules: [{ kind: "kids", mode: "either", by: "kids" }, { kind: "sides", mode: "mix", by: "wishes" }] };
    const brief = resetAnswers(readSeatingBrief(docWith(stored)));
    expect(brief).toEqual({ answers: {}, skipped: false, pins: { g1: "t1" }, emphasis: "families-tight", rules: [{ kind: "sides", mode: "mix", by: "wishes" }] });
  });
});

describe("a stored rule that no longer reads", () => {
  it("clears the answer that made it, so the question is asked again, and keeps answers that made no rule", () => {
    const stored = { answers: { kids: "either", band: "no" }, rules: [{ kind: "kids", mode: "sideways", by: "kids" }] };
    expect(readSeatingBrief(docWith(stored)).answers).toEqual({ band: "no" });
  });
});
