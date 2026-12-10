import { describe, expect, it } from "vitest";
import { emptySeatingBrief } from "./brief";
import { solve, type SolveInput } from "./solve";
import { bigWedding, planOf, smallFamilies, tight, unevenWedding } from "./fixtures";
import { apartMap, packedStart } from "./start";
import { score, spread, tableScore, violations, type Plan } from "./score";
import { newGuest, newTable } from "@/lib/model/factories";

const input = (plan: Plan, over: Partial<SolveInput> = {}): SolveInput => ({ ...plan, frozen: {}, seed: 1, ...over });
const seatedAt = (plan: Plan, assignment: Record<string, string>) => {
  const at = new Map(plan.tables.map((t) => [t.id, [] as string[]]));
  for (const [id, tb] of Object.entries(assignment)) at.get(tb)!.push(id);
  return at;
};
const totalOf = (plan: Plan, at: Map<string, string[]>) => plan.tables.reduce((s, t) => s + tableScore(plan, t, at.get(t.id)!), 0) + spread(plan, at);

/** The old way: one guest at a time, in id order, to whichever table scores best then. */
function greedy(plan: Plan): number {
  const at = new Map(plan.tables.map((t) => [t.id, [] as string[]]));
  for (const id of [...plan.guests.keys()].sort()) {
    let best: [number, string] | null = null;
    for (const t of plan.tables) {
      const here = at.get(t.id)!;
      if (here.length >= t.capacity) continue;
      const gain = tableScore(plan, t, [...here, id]) - tableScore(plan, t, here);
      if (!best || gain > best[0]) best = [gain, t.id];
    }
    if (best) at.get(best[1])!.push(id);
  }
  return totalOf(plan, at);
}

describe("solve", () => {
  for (const [name, make] of [["smallFamilies", smallFamilies], ["bigWedding", bigWedding]] as const) {
    it(`never exceeds capacity or seats an apart pair together (${name})`, () => {
      const plan = make();
      const ids = [...plan.guests.keys()];
      plan.constraints = [{ id: "c", kind: "apart", guestIds: [ids[0]!, ids[1]!], note: "" }];
      const result = solve(input(plan));
      expect(violations(plan, seatedAt(plan, result.assignment))).toEqual([]);
      expect(Object.keys(result.assignment).length + result.unplaced.length).toBe(ids.length);
    });
  }

  it("keeps frozen guests where they are, and they count toward capacity", () => {
    const plan = smallFamilies();
    const frozen = Object.fromEntries([...plan.guests.keys()].slice(0, 8).map((id) => [id, "t1"]));
    const result = solve(input(plan, { frozen }));
    for (const [id, tb] of Object.entries(frozen)) expect(result.assignment[id]).toBe(tb);
    const atT1 = Object.values(result.assignment).filter((tb) => tb === "t1");
    expect(atT1).toHaveLength(8);
  });

  it("gives the same plan for the same seed, and for shuffled input order", () => {
    const plan = smallFamilies();
    const a = solve(input(plan));
    const shuffled = planOf([...plan.guests.values()].reverse(), [...plan.tables].reverse());
    const b = solve(input(shuffled));
    expect(b.assignment).toEqual(a.assignment);
    expect(solve(input(plan)).assignment).toEqual(a.assignment);
  });

  it("seats a family that fits one table at one table", () => {
    const plan = smallFamilies();
    const { assignment } = solve(input(plan));
    for (let f = 0; f < 6; f++) expect(new Set([0, 1, 2, 3].map((m) => assignment[`f${f}m${m}`])).size).toBe(1);
  });

  it("puts a group bigger than a table on neighbouring tables", () => {
    const plan = bigWedding();
    const { assignment } = solve(input(plan));
    const at = (id: string) => plan.tables.find((t) => t.id === assignment[id])!;
    for (let gr = 0; gr < 12; gr++) {
      const hosts = [...new Set([...plan.guests.keys()].filter((id) => id.startsWith(`g${gr}f`)).map((id) => at(id)))];
      expect(hosts.length).toBeLessThanOrEqual(3);
      for (const a of hosts) for (const b of hosts) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThanOrEqual(450);
    }
  });

  it("scores at least what the greedy way does", () => {
    for (const make of [smallFamilies, bigWedding]) {
      const plan = make();
      const result = solve(input(plan));
      expect(totalOf(plan, seatedAt(plan, result.assignment))).toBeGreaterThanOrEqual(greedy(plan));
    }
  });

  it("improves on its own packed start when nothing tiles neatly, and still obeys every hard rule", () => {
    const plan = unevenWedding();
    const result = solve(input(plan));
    expect(result.score).toBeGreaterThan(score(plan, packedStart(plan, {}, apartMap(plan)).at).total);
    expect(violations(plan, seatedAt(plan, result.assignment))).toEqual([]);
    expect(result.unplaced).toEqual([]);
  });

  it("holds capacity when there are too many guests, and says why the rest have no seat", () => {
    const plan = tight();
    const result = solve(input(plan));
    expect(Object.keys(result.assignment)).toHaveLength(8);
    expect(result.unplaced).toHaveLength(2);
    expect(result.unplaced[0]!.reason).toBe("no table has a free seat");
  });

  it("leaves a guest unseated rather than seat them with someone they must be kept apart from", () => {
    const a = newGuest({ id: "a", rsvpStatus: "confirmed" });
    const b = newGuest({ id: "b", rsvpStatus: "confirmed" });
    const plan = planOf([a, b], [newTable({ id: "t1", label: "t1", capacity: 4 })], { constraints: [{ id: "c", kind: "apart", guestIds: ["a", "b"], note: "" }] });
    const result = solve(input(plan, { frozen: { a: "t1" } }));
    expect(result.assignment).toEqual({ a: "t1" });
    expect(result.unplaced).toEqual([{ guestId: "b", reason: "every table with room has someone they must be kept apart from" }]);
  });

  it("returns nothing for no tables and nobody", () => {
    expect(solve(input(planOf([], [])))).toMatchObject({ assignment: {}, unplaced: [] });
    const result = solve(input(planOf([newGuest({ id: "a", rsvpStatus: "confirmed" })], [])));
    expect(result.unplaced).toEqual([{ guestId: "a", reason: "no table has a free seat" }]);
  });

  it("ignores a frozen guest whose table is gone, and places them", () => {
    const plan = smallFamilies();
    const id = [...plan.guests.keys()][0]!;
    expect(solve(input(plan, { frozen: { [id]: "gone" } })).assignment[id]).toBeDefined();
  });

  // Under a second on a quiet machine; CI shares its cores, so the bound only catches a plan that has gone wrong.
  it("solves a 180-guest wedding in a few seconds at most", () => {
    const plan = bigWedding();
    const start = performance.now();
    solve(input(plan));
    expect(performance.now() - start).toBeLessThan(4000);
  });

  describe("the brief's rules", () => {
    const guests = Array.from({ length: 8 }, (_, i) => newGuest({ id: `g${i}`, rsvpStatus: "confirmed" }));
    const tables = [newTable({ id: "t1", label: "t1", x: 0, y: 0, capacity: 4 }), newTable({ id: "t2", label: "t2", x: 500, y: 0, capacity: 4, designation: "top-table" })];
    const withRules = (rules: Plan["brief"]["rules"]) => planOf(guests, tables, { brief: { ...emptySeatingBrief(), rules }, zones: [{ id: "z", label: "Door", x: 450, y: -50, width: 100, height: 100, colour: "" }] });

    it("seats a topTable guest at the top table", () => {
      const plan = withRules([{ kind: "topTable", guestIds: ["g3"], by: "topTable" }]);
      expect(solve(input(plan)).assignment["g3"]).toBe("t2");
    });

    it("seats a nearZone guest at the table by the zone, and an awayFromZone guest at the other", () => {
      const near = solve(input(withRules([{ kind: "nearZone", zoneId: "z", guestIds: ["g5"], by: "access" }])));
      const away = solve(input(withRules([{ kind: "awayFromZone", zoneId: "z", guestIds: ["g5"], by: "band" }])));
      expect(near.assignment["g5"]).toBe("t2");
      expect(away.assignment["g5"]).toBe("t1");
    });
  });
});

describe("wishes from the couple's own words", () => {
  const withRules = (plan: Plan, rules: Plan["brief"]["rules"]) => ({ ...plan, brief: { ...emptySeatingBrief(), rules } });
  const fam = (f: number) => [0, 1, 2, 3].map((m) => `f${f}m${m}`);
  const tablesOf = (assignment: Record<string, string>, ids: string[]) => new Set(ids.map((id) => assignment[id]));

  it("onTables puts a family on the table asked for", () => {
    const plan = withRules(smallFamilies(), [{ kind: "onTables", guestIds: fam(0), tableIds: ["t3"], weight: 10, by: "wishes" }]);
    expect([...tablesOf(solve(input(plan)).assignment, fam(0))]).toEqual(["t3"]);
  });

  it("farApart keeps two families off the same table, and at opposite ends when it matters most", () => {
    const plan = withRules(smallFamilies(), [{ kind: "farApart", guestIds: fam(0), otherIds: fam(1), weight: 10, by: "wishes" }]);
    const { assignment } = solve(input(plan));
    const a = tablesOf(assignment, fam(0));
    const b = tablesOf(assignment, fam(1));
    expect([...a].some((t) => b.has(t))).toBe(false);
    expect(new Set([...a, ...b])).toEqual(new Set(["t1", "t3"]));
  });

  it("sameTable gathers friends who belong to no group", () => {
    const people = Array.from({ length: 12 }, (_, i) => newGuest({ id: `p${i}`, rsvpStatus: "confirmed" }));
    const tables = [0, 1, 2].map((i) => newTable({ id: `t${i}`, label: `t${i}`, x: i * 200, y: 0, capacity: 4 }));
    const friends = ["p0", "p5", "p7", "p9"];
    const plan = withRules(planOf(people, tables), [{ kind: "sameTable", guestIds: friends, weight: 5, by: "wishes" }]);
    expect(tablesOf(solve(input(plan)).assignment, friends).size).toBe(1);
  });

  // Ungrouped guests and a row of tables: nothing else pulls, so a wish decides.
  const row = (guests: number, tables: number, capacity: number, over: Plan["brief"]["rules"], top?: number) => {
    const people = Array.from({ length: guests }, (_, i) => newGuest({ id: `p${i}`, rsvpStatus: "confirmed" }));
    const ts = Array.from({ length: tables }, (_, i) => newTable({ id: `t${i}`, label: `t${i}`, x: i * 200, y: 0, capacity, designation: i === top ? "top-table" : null }));
    return withRules(planOf(people, ts), over);
  };
  const countAt = (assignment: Record<string, string>, ids: string[]) => ids.reduce<Record<string, number>>((n, id) => ({ ...n, [assignment[id]!]: (n[assignment[id]!] ?? 0) + 1 }), {});

  it("notOnTables keeps a family off the tables named", () => {
    const plan = withRules(smallFamilies(), [{ kind: "notOnTables", guestIds: fam(0), tableIds: ["t1", "t2"], weight: 10, by: "wishes" }]);
    expect([...tablesOf(solve(input(plan)).assignment, fam(0))]).toEqual(["t3"]);
  });

  it("nearTables seats guests at or beside the table named", () => {
    const plan = row(9, 5, 3, [{ kind: "nearTables", guestIds: ["p0", "p1"], tableIds: ["t4"], weight: 10, by: "wishes" }]);
    const { assignment } = solve(input(plan));
    expect(["t3", "t4"]).toContain(assignment["p0"]);
    expect(["t3", "t4"]).toContain(assignment["p1"]);
  });

  it("spreadOut puts friends at different tables", () => {
    const friends = ["p0", "p1", "p2", "p3"];
    const plan = row(8, 4, 3, [{ kind: "spreadOut", guestIds: friends, weight: 5, by: "wishes" }]);
    expect(tablesOf(solve(input(plan)).assignment, friends).size).toBe(4);
  });

  it("nearEachOther keeps a group too big for one table on neighbouring tables", () => {
    const group = Array.from({ length: 8 }, (_, i) => `p${i}`);
    const plan = row(12, 6, 4, [{ kind: "nearEachOther", guestIds: group, weight: 10, by: "wishes" }]);
    const used = [...tablesOf(solve(input(plan)).assignment, group)].map((t) => Number(t.slice(1))).sort();
    expect(used[used.length - 1]! - used[0]!).toBeLessThanOrEqual(1);
  });

  it("nearTopTable and awayFromTopTable decide which end of the room", () => {
    const near = solve(input(row(6, 5, 3, [{ kind: "nearTopTable", guestIds: ["p0"], weight: 10, by: "wishes" }], 0)));
    // The top table itself is kept for those named for it, so "near" means the table beside it.
    expect(near.assignment["p0"]).toBe("t1");
    const away = solve(input(row(6, 5, 3, [{ kind: "awayFromTopTable", guestIds: ["p0"], weight: 10, by: "wishes" }], 0)));
    expect(["t3", "t4"]).toContain(away.assignment["p0"]);
  });

  it("maxPerTable caps how many of a set share a table", () => {
    const friends = ["p0", "p1", "p2", "p3", "p4", "p5"];
    const plan = row(12, 4, 4, [{ kind: "maxPerTable", guestIds: friends, max: 2, weight: 10, by: "wishes" }]);
    expect(Math.max(...Object.values(countAt(solve(input(plan)).assignment, friends)))).toBeLessThanOrEqual(2);
  });
});
