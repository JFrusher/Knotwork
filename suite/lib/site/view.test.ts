import { readFileSync } from "node:fs";
import { migrate } from "@jfrusher/knotwork";
import { expect, test } from "vitest";
import { readTimeline } from "@/lib/model/slices";
import { patchSection, withLook, withOurs } from "./site";
import { siteSchema, siteSnapshot } from "./snapshot";
import { siteView } from "./view";

const raw = JSON.parse(readFileSync("public/fixtures/example-wedding.knotwork.json", "utf8")) as Record<string, any>;
const sectionOf = (doc: Record<string, unknown>, id: string) => siteView(migrate(doc)).sections.find((section) => section.id === id);

test("the day shows what is marked for the Order of the day, and nothing else of the timeline", () => {
  const day = sectionOf(raw, "day")!;
  const blocks = readTimeline(migrate(raw)).blocks;
  const marked = blocks.filter((block) => block.outputs.includes("order-of-day"));
  expect(marked.length).toBeLessThan(blocks.length);
  expect(day.items.map((item) => item.title).sort()).toEqual(marked.map((block) => block.label).sort());
  // In the order they happen: half past midnight is the end of the day, not the start.
  expect([day.items[0]!.time, day.items.at(-1)!.time]).toEqual(["13:00", "00:40"]);
  expect(day.items.find((item) => item.title === "Ceremony")).toMatchObject({ text: "Orangery" });
  // A note on the ceremony is for the couple and their suppliers.
  expect(JSON.stringify(siteView(migrate(raw)))).not.toContain("Registrar will not move this.");
});

test("a time changed in Timeline is the time on the site", () => {
  const blocks = raw["timeline"].blocks.map((block: { label: string }) => (block.label === "Ceremony" ? { ...block, anchorMin: 11 * 60 + 5 } : block));
  const day = sectionOf({ ...raw, timeline: { ...raw["timeline"], blocks } }, "day")!;
  expect(day.items.find((item) => item.title === "Ceremony")!.time).toBe("11:05");
});

test("times only leaves the places out", () => {
  const day = sectionOf({ ...raw, site: patchSection({}, "day", { layout: "times" }) }, "day")!;
  expect(day.items.every((item) => item.text === "" && item.title && item.time)).toBe(true);
});

test("the map is a link to the venue and the address, never a map drawn on the page", () => {
  const travel = sectionOf({ ...raw, site: patchSection({}, "travel", { address: "Mill Lane, AB1 2CD" }) }, "travel")!;
  expect(travel.button).toEqual({ label: "Open in maps", href: "https://www.google.com/maps/search/?api=1&query=The%20Old%20Granary%2C%20Mill%20Lane%2C%20AB1%202CD" });
});

test("a section with nothing in it says so, and a link that is not one is left out", () => {
  expect(sectionOf({ ...raw, site: {} }, "gifts")!.empty).toBe(true);
  const gifts = sectionOf({ ...raw, site: patchSection({}, "gifts", { link: "javascript:alert(1)" }) }, "gifts")!;
  expect(gifts).toMatchObject({ button: null, empty: true });
  expect(sectionOf(raw, "reply")!.empty).toBe(false);
  expect(sectionOf({}, "travel")!.empty).toBe(true);
});

test("a site in our style follows it, and one in a look of its own does not", () => {
  const style = { colours: "navy", lettering: "bold", layout: "modern" };
  const drawn = (site: unknown, rest: Record<string, unknown> = { style }) => siteView(migrate({ ...raw, ...rest, site }));
  const ours = drawn(withOurs({ look: "script" }));
  expect(ours).toMatchObject({ look: "modern", style: { lettering: "bold", palette: { accent: "#26406b" } } });
  expect(drawn({ look: "script" })).not.toHaveProperty("style");
  expect(drawn(withLook(withOurs({}), "script")).look).toBe("script");
  // The style itself undone: back to its own look, not to a style nobody chose.
  expect(drawn(withOurs({ look: "script" }), {})).toMatchObject({ look: "script" });
});

test("the published page carries the style, and one published before there was a style still opens", () => {
  const style = { colours: { main: "#123a5c", second: "#f7d7da" }, lettering: "elegant", layout: "classic" };
  const page = siteSnapshot(migrate({ ...raw, style, site: withOurs({}) }), null, null);
  expect(siteSchema.parse(JSON.parse(JSON.stringify(page)))).toEqual(page);
  const before = siteSnapshot(migrate(raw), null, null);
  // No trace of it, or every published site would publish itself again.
  expect(Object.keys(before)).not.toContain("style");
  expect(siteSchema.parse(before)).toEqual(before);
  expect(siteSchema.safeParse({ ...page, style: { ...page.style, palette: { ...page.style!.palette, line: "red;}" } } }).success).toBe(false);
});

test("Who made our day names only the suppliers the couple ticked, and nothing to reach them by", () => {
  expect(sectionOf({ ...raw, site: patchSection({}, "thanks", { on: true }) }, "thanks")).toMatchObject({ items: [], empty: true });
  const florist = raw["crew"].teams.find((team: { tag: string }) => team.tag === "florist");
  const thanks = sectionOf({ ...raw, site: patchSection({}, "thanks", { on: true, teams: [florist.id, "gone"] }) }, "thanks")!;
  expect(thanks.items).toEqual([{ time: "", title: florist.name, text: "Florist", link: null }]);
});

test("a guest's page still opens when it holds a section from a newer version, without that section", () => {
  const page = siteSnapshot(migrate(raw), null, null);
  const newer = { ...page, sections: [...page.sections, { id: "from-a-newer-version", heading: "New", text: "", button: null, items: [], empty: false }] };
  expect(siteSchema.parse(newer)).toEqual(page);
  // A section this version knows is still held to its shape.
  expect(siteSchema.safeParse({ ...page, sections: [{ id: "gifts" }] }).success).toBe(false);
});
