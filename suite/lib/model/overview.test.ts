// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { doneSoFar, overview, type AreaId } from "./overview";

const raw = JSON.parse(readFileSync(join(process.cwd(), "public", "fixtures", "example-wedding.knotwork.json"), "utf8"));
const byId = (areas: ReturnType<typeof overview>) =>
  Object.fromEntries(areas.map((area) => [area.id, area])) as Record<AreaId, (typeof areas)[number]>;

describe("the front page's measures", () => {
  it("counts the tables laid, not one that has since been taken out of the room", () => {
    const [first] = Object.keys(raw.seating.tables);
    const doc = { ...raw, tools: { shown: ["tables"] }, tableSetups: { setups: [{ id: "s", name: "Simple", tableIds: [first, "gone"] }] } };
    expect(byId(overview(migrate(doc), doc)).tables).toMatchObject({ summary: "1 of 14 laid", detail: "Simple" });
  });

  it("says how far along each part of the example wedding is", () => {
    const areas = byId(overview(migrate(raw), raw));

    expect(areas.guests).toMatchObject({ summary: "106 guests", detail: "95 said yes · 5 yet to reply · 6 said no" });
    expect(areas.guests.progress).toBeCloseTo(101 / 106);
    expect(areas.money).toMatchObject({ summary: "£15,865 of £24,000", detail: "£3,325 paid · £12,540 to pay" });
    expect(areas.money.progress).toBeCloseTo(3325 / 15865);
    // Out of those coming: the six who said no need no seat.
    expect(areas.seating).toMatchObject({ summary: "97 of 100 seated", detail: "14 tables", progress: 0.97 });
    expect(areas["place-cards"]).toMatchObject({ summary: "100 cards", detail: "Drawn from the room" });
    expect(areas.timeline).toMatchObject({ summary: "27 blocks", detail: "07:00 to 01:00 +1" });
    expect(areas.delegation).toMatchObject({
      summary: "9 jobs",
      detail: "All have somebody · 1 of 3 suppliers confirmed",
      progress: 1,
    });
    expect(areas["group-shots"].summary).toBe("26 shots");
    // Twenty tasks before the day, seven of them done.
    expect(areas.checklist).toMatchObject({ summary: "13 to do", detail: "7 done" });
    expect(areas.ceremony).toMatchObject({ summary: "12 parts, 36 minutes", detail: "6 groups walking" });
    expect(areas.website).toMatchObject({ summary: "6 sections", detail: "Modern design" });
    // 100 coming and 30 for the evening; fizz, wine and beer priced, and 4 lines not.
    expect(areas.bar).toMatchObject({ summary: "Drinks for 100, and 30 in the evening", detail: "About £1,206, 4 lines with no price" });
  });

  it("leaves out the areas of tools the wedding does not show, and always keeps the guests", () => {
    const removed = { ...raw, tools: { shown: ["timeline", "money"] } };
    expect(overview(migrate(removed), removed).map((area) => area.id)).toEqual(["guests", "money", "timeline"]);
  });

  it("says there is nothing yet, rather than that nothing is wrong, on an empty wedding", () => {
    const empty = migrate({});
    for (const area of overview(empty, {})) {
      expect(area.summary, area.id).toMatch(/^No /);
      expect(area.progress, area.id).toBeNull();
    }
  });

  it("names the couple's own style as the website's design, not the look it is laid out like", () => {
    const styled = { ...raw, style: { colours: "navy", lettering: "bold", layout: "script" }, site: { ...raw.site, ours: true } };
    expect(byId(overview(migrate(styled), styled)).website.detail).toBe("Our style");
  });

  it("counts what is done, and adding guests takes none of it away", () => {
    const before = doneSoFar(migrate(raw));
    expect(before).toEqual(["101 replies in", "97 seated", "7 tasks done"]);

    const guest = Object.values(raw.guests)[0] as object;
    const more = { ...raw, guests: { ...raw.guests, extra: { ...guest, id: "extra", rsvpStatus: "pending", assignedTableId: null, assignedSeatIndex: null } } };
    expect(doneSoFar(migrate(more))).toEqual(before);
  });
});
