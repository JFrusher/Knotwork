import { describe, expect, it } from "vitest";
import { emptyKnotwork } from "@jfrusher/knotwork";
import { planned, SHARES, usualPlan } from "@/lib/money/plan";
import { readCrew, readSeating, readShots, readTimeline } from "@/lib/model/slices";
import { hiddenToolIds } from "@/lib/model/toolbox";
import { startBudget, startPhotos, startTables, startTimeline, wantsStarter } from "./starters";
import { photoList } from "./photos";
import { tablesFor } from "./tables";
import { dayTemplate } from "./timeline";

describe("calculators", () => {
  it("splits the whole budget into lines that add up to it", () => {
    expect(SHARES.reduce((sum, [, percent]) => sum + percent, 0)).toBe(100);
    const plan = usualPlan(20000);
    expect(plan[0]).toMatchObject({ what: "Venue and catering", amount: 9000 });
    expect(planned(plan)).toBe(20000);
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

describe("starters", () => {
  // The document as the store would hold it after these slices were written.
  const after = (doc: ReturnType<typeof emptyKnotwork>, slices: Array<[string, unknown]>) =>
    ({ ...doc, ...Object.fromEntries(slices) }) as ReturnType<typeof emptyKnotwork>;
  const raw = (doc: ReturnType<typeof emptyKnotwork>) => doc as unknown as Record<string, unknown>;

  it("fills each empty part once, and switches its tool on", () => {
    const empty = emptyKnotwork();
    for (const calculator of ["budget", "tables", "timeline", "photos"] as const) expect(wantsStarter(calculator, empty)).toBe(true);
    expect(wantsStarter("drinks", empty)).toBe(false);

    const budget = after(empty, startBudget(empty, raw(empty), 20000));
    expect(readCrew(budget)).toMatchObject({ budget: 20000 });
    expect(planned(readCrew(budget).plan)).toBe(20000);
    expect(hiddenToolIds(budget).has("money")).toBe(false);
    expect(wantsStarter("budget", budget)).toBe(false);

    const tables = after(empty, startTables(empty, raw(empty), 13, 10, "round"));
    expect(Object.values(readSeating(tables).tables).map((table) => table.capacity)).toEqual(Array(13).fill(10));
    expect(readSeating(tables).room.height).toBeGreaterThanOrEqual(150 + 4 * 240);
    expect(wantsStarter("tables", tables)).toBe(false);

    const banquet = after(empty, startTables(empty, raw(empty), 6, 11, "long"));
    const long = Object.values(readSeating(banquet).tables);
    expect(long).toHaveLength(6);
    expect(long[0]).toMatchObject({ type: "rect", capacity: 11, perSideSeats: { top: 6, bottom: 5, left: 0, right: 0 }, sizeUnits: { shape: "rect", width: 360, height: 100 } });
    // no two long tables share a spot, and all sit inside the room's width
    expect(new Set(long.map((table) => `${table.x},${table.y}`)).size).toBe(6);
    expect(Math.max(...long.map((table) => table.x + 360 * 0.7 / 2))).toBeLessThanOrEqual(1200);

    const day = after(empty, startTimeline(empty, raw(empty), [["13:00", "Ceremony"], ["14:00", "Drinks reception"]]));
    expect(readTimeline(day).blocks.map((block) => block.label)).toEqual(["Ceremony", "Drinks reception"]);
    expect(wantsStarter("timeline", day)).toBe(false);

    const photos = after(empty, startPhotos(empty, raw(empty), ["Everyone"]));
    expect(readShots(photos).sections.at(-1)).toMatchObject({ name: "Family photos", shots: [{ label: "Everyone" }] });
    expect(wantsStarter("photos", photos)).toBe(false);
  });

  it("refuses what makes no sense", () => {
    const empty = emptyKnotwork();
    expect(() => startBudget(empty, raw(empty), 0)).toThrow();
    expect(() => startTables(empty, raw(empty), 0, 10, "round")).toThrow();
    expect(() => startPhotos(empty, raw(empty), [])).toThrow();
  });
});
