import { expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { planningDate } from "@/lib/assistant/outward";
import { rowsOf } from "./ActionCard";

it("shows what applying would do: a task the plan takes in once another is left out, and the one left out", () => {
  const jobs = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: `x${n}`, blockId: null, label: `Task ${n}`, dueOn: `2027-01-0${n}`, status: "todo" }));
  const doc = migrate({ ...emptyKnotwork(), event: { ...emptyKnotwork().event, partners: ["Alex", "Sam"] }, crew: { jobs } });
  const full = planningDate(doc, new Set(), "2026-12-03")!;
  const live = planningDate(doc, new Set(["x1"]), "2026-12-03")!;
  // The agenda holds six: without the first, the seventh comes in.
  expect(full.steps.map((s) => s.key)).not.toContain("x7");
  const x1 = full.steps.find((s) => s.key === "x1")!;
  expect(rowsOf(full, live, [x1]).map(({ step, left }) => [step.key, step.to, left])).toEqual([
    ["x1", "Alex", true],
    ["x2", "Alex", false],
    ["x3", "Sam", false],
    ["x4", "Alex", false],
    ["x5", "Sam", false],
    ["x6", "Alex", false],
    ["x7", "Sam", false],
  ]);
});

it("keeps a task the plan took in there to tick back, once it is left out too", () => {
  const jobs = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: `x${n}`, blockId: null, label: `Task ${n}`, dueOn: `2027-01-0${n}`, status: "todo" }));
  const doc = migrate({ ...emptyKnotwork(), event: { ...emptyKnotwork().event, partners: ["Alex", "Sam"] }, crew: { jobs } });
  const full = planningDate(doc, new Set(), "2026-12-03")!;
  const x1 = full.steps.find((s) => s.key === "x1")!;
  const x7 = planningDate(doc, new Set(["x1"]), "2026-12-03")!.steps.find((s) => s.key === "x7")!;
  const live = planningDate(doc, new Set(["x1", "x7"]), "2026-12-03")!;
  expect(rowsOf(full, live, [x1, x7]).map(({ step, left }) => [step.key, left])).toEqual([
    ["x1", true],
    ["x2", false],
    ["x3", false],
    ["x4", false],
    ["x5", false],
    ["x6", false],
    ["x7", true],
  ]);
});
