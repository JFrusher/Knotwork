import { describe, expect, it } from "vitest";
import { solveAnnealed, whyNot, wishesMet, type SolveInput } from "@jfrusher/knotwork/seating";
import { briefWrite, emptySeatingBrief, withoutRule, parseSeatingBrief, type Rule } from "./brief";
import { smallFamilies } from "./fixtures";

const plan = smallFamilies();
const ids = [...plan.guests.keys()];
const [t1, t2] = plan.tables.map((t) => t.id) as [string, string];
const on = (tableId: string): Rule => ({ kind: "onTables", guestIds: [ids[0]!], tableIds: [tableId], weight: 10, by: "wishes" });
const withRules = (rules: Rule[]): SolveInput => ({ ...plan, brief: { ...emptySeatingBrief(), rules }, frozen: {}, seed: 1 });

describe("the couple's wishes", () => {
  it("says which are met, and passes over their answers about kids and sides", () => {
    const input = withRules([{ kind: "sides", mode: "mix", by: "sides" }, on(t1)]);
    expect(wishesMet(input, { [ids[0]!]: t1 })).toEqual([{ index: 1, met: true }]);
    expect(wishesMet(input, { [ids[0]!]: t2 })).toEqual([{ index: 1, met: false }]);
  });

  it("names the wish another one clashes with", () => {
    const input = withRules([on(t1), on(t2)]);
    const { assignment } = solveAnnealed(input);
    const missed = wishesMet(input, assignment).filter((w) => !w.met);
    expect(missed).toHaveLength(1);
    expect(whyNot(input, missed[0]!.index)).toEqual({ kind: "clashes", with: [1 - missed[0]!.index] });
  });

  it("says when a wish cannot be met even on its own", () => {
    const guests = ids.slice(0, 2);
    const input = withRules([{ kind: "sameTable", guestIds: guests, weight: 10, by: "wishes" }]);
    input.constraints = [{ kind: "apart", guestIds: [guests[0]!, guests[1]!] }];
    expect(whyNot(input, 0)).toEqual({ kind: "impossible" });
  });
});

describe("re-seating from the plan as it stands", () => {
  it("moves hardly anyone when one guest is new", () => {
    const first = solveAnnealed(withRules([]));
    const newcomer = Object.keys(first.assignment)[0]!;
    const { [newcomer]: _new, ...from } = first.assignment;
    const again = solveAnnealed({ ...withRules([]), from });
    const moved = Object.keys(from).filter((id) => again.assignment[id] !== from[id]);
    expect(again.assignment[newcomer]).toBeDefined();
    expect(moved.length).toBeLessThanOrEqual(2);
  });
});

describe("the later kinds of wish", () => {
  it("at least so many with somebody is met and reported", () => {
    const [lily, ...cousins] = ids.slice(0, 4) as [string, string, string, string];
    const input = withRules([{ kind: "atLeast", guestIds: cousins, otherIds: [lily], max: 2, weight: 10, by: "wishes" }]);
    expect(wishesMet(input, solveAnnealed(input).assignment)).toEqual([{ index: 0, met: true }]);
  });

  it("is stored apart, so an older tab keeps it, and is read back with the rest", () => {
    const brief = { ...emptySeatingBrief(), rules: [on(t1), { kind: "eachFamily", guestIds: [], weight: 5, by: "wishes" } as Rule] };
    const [, stored] = briefWrite({}, brief);
    expect((stored as { rules: unknown[] }).rules).toHaveLength(1);
    expect(parseSeatingBrief(stored).rules).toEqual(brief.rules);
  });
});

describe("dropping a wish", () => {
  it("takes the one meant wherever it now is, and asks its question again", () => {
    const top = { kind: "topTable" as const, guestIds: ["a"], by: "topTable" };
    const near = { kind: "sameTable" as const, guestIds: ["b", "c"], weight: 5, by: "wishes" };
    const brief = { ...emptySeatingBrief(), answers: { topTable: "a", sides: "mix" }, rules: [{ ...near }, { ...top }] };
    expect(withoutRule(brief, { ...top })).toMatchObject({ rules: [near], answers: { sides: "mix" } });
  });
});
