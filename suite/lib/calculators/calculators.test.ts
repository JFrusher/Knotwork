import { describe, expect, it } from "vitest";
import { emptyKnotwork } from "@jfrusher/knotwork";
import { splitBudget, SHARES } from "./budget";
import { handoffHref, planHandoff, readHandoff, type Handoff } from "./handoff";
import { photoList } from "./photos";
import { tablesFor } from "./tables";
import { dayTemplate } from "./timeline";

describe("calculators", () => {
  it("splits the whole budget", () => {
    expect(SHARES.reduce((sum, [, percent]) => sum + percent, 0)).toBe(100);
    const { lines, perGuest } = splitBudget(20000, 80);
    expect(lines[0]).toEqual({ what: "Venue and catering", percent: 45, amount: 9000 });
    expect(perGuest).toBe(250);
    expect(splitBudget(1000, 0).perGuest).toBeNull();
  });

  it("times a day from the ceremony, and refuses a bad clock", () => {
    const day = dayTemplate({ ceremony: "13:00", travel: true });
    expect(day[0]).toEqual(["10:00", "Getting ready"]);
    expect(day).toContainEqual(["13:30", "Travel to the reception"]);
    expect(day).toContainEqual(["14:00", "Drinks reception"]);
    expect(day.at(-1)).toEqual(["23:30", "Last dance"]);
    // An early ceremony loses only the moments before midnight.
    expect(dayTemplate({ ceremony: "01:00", travel: false })[0]).toEqual(["00:30", "Guests arrive"]);
    expect(() => dayTemplate({ ceremony: "25:00", travel: false })).toThrow();
  });

  it("counts tables after the top table", () => {
    expect(tablesFor({ guests: 100, seats: 10, top: 8 })).toEqual({ tables: 10, spare: 8 });
    expect(tablesFor({ guests: 5, seats: 10, top: 8 })).toEqual({ tables: 0, spare: 3 });
    expect(() => tablesFor({ guests: 5, seats: 0, top: 0 })).toThrow();
  });

  it("orders family photos, each family before both", () => {
    const one = { name: "Sam", parents: true, siblings: false, grandparents: true };
    const other = { name: "Alex", parents: false, siblings: true, grandparents: false };
    expect(photoList(one, other, false)).toEqual([
      "The couple with Sam's parents",
      "The couple with Sam's grandparents",
      "The couple with Sam's whole family",
      "The couple with Alex's siblings",
      "The couple with Alex's whole family",
      "The couple with both families",
      "Everyone",
    ]);
  });
});

describe("handoff", () => {
  const all: Handoff[] = [
    { kind: "budget", budget: 20000 },
    { kind: "moments", moments: [["13:00", "Ceremony"]] },
    { kind: "tables", tables: 3, seats: 10 },
    { kind: "shots", shots: ["Everyone"] },
  ];

  it("reads back what it wrote, and nothing else", () => {
    for (const handoff of all) expect(readHandoff(new URL(handoffHref(handoff), "https://x").hash)).toEqual(handoff);
    expect(readHandoff("#from-calculator=1")).toBeNull();
    expect(readHandoff("#keep=%7B")).toBeNull();
    expect(readHandoff(`#keep=${encodeURIComponent(JSON.stringify({ kind: "budget", budget: -1 }))}`)).toBeNull();
    expect(readHandoff(`#keep=${encodeURIComponent(JSON.stringify({ kind: "tables", tables: 999, seats: 10 }))}`)).toBeNull();
  });

  it("writes each kind into its own slice", () => {
    const doc = emptyKnotwork();
    const raw = doc as unknown as Record<string, unknown>;
    const written = Object.fromEntries(all.flatMap((handoff) => planHandoff(handoff, doc)!.slices(raw)));
    expect((written["crew"] as { budget: number }).budget).toBe(20000);
    expect(Object.values((written["seating"] as { tables: Record<string, { capacity: number }> }).tables).map((t) => t.capacity)).toEqual([10, 10, 10]);
    expect((written["shots"] as { sections: Array<{ name: string; shots: unknown[] }> }).sections.at(-1)).toMatchObject({ name: "Family photos", shots: [{ label: "Everyone" }] });
    expect(written["timeline"]).toBeDefined();
  });
});
