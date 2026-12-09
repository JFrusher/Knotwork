import { expect, test } from "vitest";
import { answerQuestion, emptySeatingBrief } from "./brief";
import { nextQuestion, QUESTIONS, rulesFor } from "./questions";

const q = (id: string) => QUESTIONS.find((x) => x.id === id)!;

test("kids with-parents becomes a kids rule", () => {
  expect(rulesFor(q("kids"), "with-parents", {})).toEqual([{ kind: "kids", mode: "with-parents" }]);
});

test("mix becomes a sides rule", () => {
  expect(rulesFor(q("sides"), "mix", {})).toEqual([{ kind: "sides", mode: "mix" }]);
});

test("emphasis makes no rule; answering it sets the emphasis", () => {
  expect(rulesFor(q("emphasis"), "even-tables", {})).toEqual([]);
  expect(answerQuestion(emptySeatingBrief(), "emphasis", "even-tables", []).emphasis).toBe("even-tables");
});

test("topTable with guests becomes a topTable rule and is refused with no guests", () => {
  expect(rulesFor(q("topTable"), "yes", { guestIds: ["g1"] })).toEqual([{ kind: "topTable", guestIds: ["g1"] }]);
  expect(() => rulesFor(q("topTable"), "yes", {})).toThrow(/at least one guest/);
  expect(rulesFor(q("topTable"), "no", {})).toEqual([]);
});

test("access near a zone becomes nearZone for those guests; band becomes awayFromZone", () => {
  expect(rulesFor(q("access"), "yes", { guestIds: ["g1"], zoneId: "z1" })).toEqual([{ kind: "nearZone", zoneId: "z1", guestIds: ["g1"] }]);
  expect(rulesFor(q("band"), "yes", { guestIds: ["g2"], zoneId: "z2" })).toEqual([{ kind: "awayFromZone", zoneId: "z2", guestIds: ["g2"] }]);
  expect(() => rulesFor(q("access"), "yes", { guestIds: ["g1"] })).toThrow(/zone/);
});

test("a choice the question does not offer is refused", () => {
  expect(() => rulesFor(q("kids"), "bogus", {})).toThrow(/not a choice/);
});

test("nextQuestion skips answered questions and returns null when all are answered", () => {
  let brief = emptySeatingBrief();
  expect(nextQuestion(brief)?.id).toBe("kids");
  brief = answerQuestion(brief, "kids", "either", []);
  expect(nextQuestion(brief)?.id).toBe("sides");
  for (const question of QUESTIONS) brief = answerQuestion(brief, question.id, question.choices[0]!.id, []);
  expect(nextQuestion(brief)).toBeNull();
});

test("the interview is offered only with tables, guests coming and a question left", async () => {
  const { emptyKnotwork, migrate } = await import("@jfrusher/knotwork");
  const { wantsInterview } = await import("./questions");
  const make = (extra: Record<string, unknown>) => migrate({ ...emptyKnotwork(), guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed" } }, seating: { tables: { t1: { id: "t1", label: "T1", capacity: 4 } } }, ...extra });
  expect(wantsInterview(make({}))).toBe(true);
  expect(wantsInterview(make({ seating: { tables: {} } }))).toBe(false);
  expect(wantsInterview(make({ seatingBrief: { answers: Object.fromEntries(QUESTIONS.map((x) => [x.id, "no"])) } }))).toBe(false);
});

test("a couple who said not now is not offered the interview", async () => {
  const { emptyKnotwork, migrate } = await import("@jfrusher/knotwork");
  const { wantsInterview } = await import("./questions");
  const doc = migrate({ ...emptyKnotwork(), guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed" } }, seating: { tables: { t1: { id: "t1", label: "T1", capacity: 4 } } }, seatingBrief: { skipped: true } });
  expect(wantsInterview(doc)).toBe(false);
});
