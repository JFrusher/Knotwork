import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { aloneAtTables, planAction } from "@/lib/assistant/actions";
import { isComing, readGuests, readSeating } from "@/lib/model/slices";

/** What a seating run on the example wedding comes to: the numbers that tell whether a change to the seater helped. */
function run(ids: Array<"clear-seating" | "seat-unseated" | "keep-company">) {
  let raw = JSON.parse(readFileSync("public/fixtures/example-wedding.knotwork.json", "utf8")) as Record<string, unknown>;
  for (const id of ids) {
    const plan = planAction(id, migrate(raw));
    if (!plan || plan.kind !== "write") throw new Error(`no write plan for ${id}`);
    raw = { ...raw, ...Object.fromEntries(plan.slices(raw)) };
  }
  const doc = migrate(raw);
  const coming = Object.values(readGuests(doc)).filter(isComing);
  const tables = Object.values(readSeating(doc).tables);
  const fill = tables.filter((t) => !t.designation).map((t) => coming.filter((g) => g.assignedTableId === t.id).length / t.capacity);
  return { unseated: coming.filter((g) => !g.assignedTableId).length, alone: aloneAtTables(doc).length, emptiest: Math.min(...fill), overfull: tables.filter((t) => coming.filter((g) => g.assignedTableId === t.id).length > t.capacity).length };
}

describe("seating the example wedding from nothing", () => {
  it("seats everyone coming, over no table's capacity, with almost no one left among strangers", () => {
    const seated = run(["clear-seating", "seat-unseated"]);
    expect(seated).toMatchObject({ unseated: 0, overfull: 0 });
    expect(seated.alone).toBeLessThanOrEqual(3);
  });

  it("leaves no one among strangers once Charis has sat them with their people", () => {
    expect(run(["clear-seating", "seat-unseated", "keep-company"]).alone).toBe(0);
  });
});
