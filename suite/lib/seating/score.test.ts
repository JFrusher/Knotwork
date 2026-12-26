import { describe, expect, it } from "vitest";
import { newGuest, newTable } from "@/lib/model/factories";
import type { Guest, Table, Zone } from "@/lib/model/types";
import { emptySeatingBrief, type SeatingBrief } from "./brief";
import { pairAffinity, score, violations, WEIGHTS } from "@jfrusher/knotwork/seating";
import type { Plan } from "./fixtures";

const g = (id: string, over: Partial<Guest> = {}) => newGuest({ id, rsvpStatus: "confirmed", ...over });
const t = (id: string, x: number, over: Partial<Table> = {}) => newTable({ id, label: id, capacity: 8, x, y: 0, ...over });
const plan = (guests: Guest[], tables: Table[], over: Partial<Plan> = {}): Plan => ({
  guests: new Map(guests.map((x) => [x.id, x])),
  tables,
  constraints: [],
  zones: [],
  brief: emptySeatingBrief(),
  couple: new Set(),
  ...over,
});
const brief = (over: Partial<SeatingBrief>): SeatingBrief => ({ ...emptySeatingBrief(), ...over });
const at = (m: Record<string, string[]>) => new Map(Object.entries(m));

describe("a later rule of the same kind", () => {
  it("overrides an earlier one: the couple's latest word on kids and on sides stands", () => {
    const a = g("a", { side: "a" });
    const b = g("b", { side: "a" });
    const keepAfterMix = brief({ rules: [{ kind: "sides", mode: "mix", by: "sides" }, { kind: "sides", mode: "keep", by: "wishes" }] });
    expect(pairAffinity(a, b, false, keepAfterMix)).toBe(WEIGHTS.side);
    const kid = g("k", { tags: ["kid"] });
    const kids = t("k", 200, { designation: "kids" });
    const p = plan([kid], [t("t1", 0), kids], { brief: brief({ rules: [{ kind: "kids", mode: "with-parents", by: "kids" }, { kind: "kids", mode: "kids-table", by: "wishes" }] }) });
    expect(score(p, at({ k: ["k"], t1: [] })).total).toBeGreaterThan(score(p, at({ t1: ["k"], k: [] })).total);
  });
});

describe("pair affinity", () => {
  it("is 50 for a partner and 8 for a family pair", () => {
    expect(pairAffinity(g("a"), g("b", { plusOneOf: "a" }), false, emptySeatingBrief())).toBe(50);
    expect(pairAffinity(g("a", { familyId: "f" }), g("b", { familyId: "f" }), false, brief({ emphasis: "even-tables" }))).toBe(8);
  });

  it("is 40 for a pair the couple want together", () => {
    expect(pairAffinity(g("a"), g("b"), true, emptySeatingBrief())).toBe(40);
  });

  it("stacks subgroup and group on a family", () => {
    const a = g("a", { familyId: "f", subgroupId: "s", groupId: "p" });
    const b = g("b", { familyId: "f", subgroupId: "s", groupId: "p" });
    expect(pairAffinity(a, b, false, brief({ emphasis: "even-tables" }))).toBe(8 + 5 + 3);
  });

  it("ranks same-side pairs below different-side pairs when mixing, and above when keeping", () => {
    const same = [g("a", { side: "a" }), g("b", { side: "a" })] as const;
    const diff = [g("a", { side: "a" }), g("b", { side: "b" })] as const;
    const mix = brief({ rules: [{ kind: "sides", mode: "mix", by: "sides" }] });
    const keep = brief({ rules: [{ kind: "sides", mode: "keep", by: "sides" }] });
    expect(pairAffinity(...same, false, mix)).toBeLessThan(pairAffinity(...diff, false, mix));
    expect(pairAffinity(...same, false, keep)).toBeGreaterThan(pairAffinity(...diff, false, keep));
    expect(pairAffinity(...same, false, brief({ emphasis: "mix-sides" }))).toBeLessThan(pairAffinity(...diff, false, brief({ emphasis: "mix-sides" })));
  });
});

describe("scoring a plan", () => {
  const tables = [t("t1", 0), t("t2", 100), t("t3", 1000)];

  it("scores a family together above the family split", () => {
    const guests = [g("a", { familyId: "f" }), g("b", { familyId: "f" }), g("c"), g("d")];
    const together = score(plan(guests, tables), at({ t1: ["a", "b"], t2: ["c", "d"], t3: [] }));
    const split = score(plan(guests, tables), at({ t1: ["a", "c"], t2: ["b", "d"], t3: [] }));
    expect(together.total).toBeGreaterThan(split.total);
  });

  it("scores a group split across near tables above the same split across far tables", () => {
    const guests = [g("a", { groupId: "p" }), g("b", { groupId: "p" }), g("c", { groupId: "p" }), g("d", { groupId: "p" })];
    const near = score(plan(guests, tables), at({ t1: ["a", "b"], t2: ["c", "d"], t3: [] }));
    const far = score(plan(guests, tables), at({ t1: ["a", "b"], t3: ["c", "d"], t2: [] }));
    expect(near.total).toBeGreaterThan(far.total);
  });

  it("prefers kids on the kids table when the brief says kids-table", () => {
    const kids = t("k", 200, { designation: "kids" });
    const guests = [g("a", { tags: ["kid"] })];
    const p = plan(guests, [t("t1", 0), kids], { brief: brief({ rules: [{ kind: "kids", mode: "kids-table", by: "kids" }] }) });
    expect(score(p, at({ k: ["a"], t1: [] })).total).toBeGreaterThan(score(p, at({ t1: ["a"], k: [] })).total);
  });

  it("keeps ordinary guests off the kids table", () => {
    const guests = [g("a")];
    const p = plan(guests, [t("t1", 0), t("k", 200, { designation: "kids" })]);
    expect(score(p, at({ t1: ["a"], k: [] })).total).toBeGreaterThan(score(p, at({ k: ["a"], t1: [] })).total);
  });

  it("scores uneven fill below even fill, more so for even-tables", () => {
    const guests = Array.from({ length: 6 }, (_, i) => g(`g${i}`));
    const two = [t("t1", 0), t("t2", 100)];
    const uneven = at({ t1: ["g0", "g1", "g2", "g3", "g4", "g5"], t2: [] });
    const even = at({ t1: ["g0", "g1", "g2"], t2: ["g3", "g4", "g5"] });
    const gap = (b: SeatingBrief) => score(plan(guests, two, { brief: b }), even).total - score(plan(guests, two, { brief: b }), uneven).total;
    expect(gap(emptySeatingBrief())).toBeGreaterThan(0);
    expect(gap(brief({ emphasis: "even-tables" }))).toBeGreaterThan(gap(emptySeatingBrief()));
  });

  it("pulls a nearZone guest toward the zone and an awayFromZone guest away", () => {
    const zone: Zone = { id: "z", label: "Band", x: 900, y: -50, width: 100, height: 100, colour: "" };
    const guests = [g("a")];
    const rule = (kind: "nearZone" | "awayFromZone") => brief({ rules: [{ kind, zoneId: "z", guestIds: ["a"], by: "x" }] });
    const nearBand = at({ t3: ["a"], t1: [] });
    const farFromBand = at({ t1: ["a"], t3: [] });
    const near = plan(guests, [t("t1", 0), t("t3", 1000)], { zones: [zone], brief: rule("nearZone") });
    const away = plan(guests, [t("t1", 0), t("t3", 1000)], { zones: [zone], brief: rule("awayFromZone") });
    expect(score(near, nearBand).total).toBeGreaterThan(score(near, farFromBand).total);
    expect(score(away, farFromBand).total).toBeGreaterThan(score(away, nearBand).total);
  });

  it("rewards a topTable guest at the top table", () => {
    const top = t("top", 0, { designation: "top-table" });
    const p = plan([g("a")], [top, t("t1", 100)], { brief: brief({ rules: [{ kind: "topTable", guestIds: ["a"], by: "topTable" }] }) });
    expect(score(p, at({ top: ["a"], t1: [] })).total).toBeGreaterThan(score(p, at({ t1: ["a"], top: [] })).total);
  });

  it("reports a score per table", () => {
    const result = score(plan([g("a", { plusOneOf: "b" }), g("b")], tables), at({ t1: ["a", "b"], t2: [], t3: [] }));
    expect(result.byTable["t1"]).toBeGreaterThanOrEqual(WEIGHTS.partner);
  });
});

describe("violations", () => {
  const tables = [t("t1", 0, { capacity: 2 })];

  it("reports an apart pair at one table", () => {
    const p = plan([g("a"), g("b")], tables, { constraints: [{ id: "c", kind: "apart", guestIds: ["a", "b"], note: "" }] });
    expect(violations(p, at({ t1: ["a", "b"] }))).toEqual(["apart:a:b"]);
  });

  it("reports a table over capacity", () => {
    expect(violations(plan([g("a"), g("b"), g("c")], tables), at({ t1: ["a", "b", "c"] }))).toEqual(["capacity:t1"]);
  });

  it("reports nothing for a clean plan", () => {
    expect(violations(plan([g("a")], tables), at({ t1: ["a"] }))).toEqual([]);
  });
});
