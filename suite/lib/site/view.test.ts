import { readFileSync } from "node:fs";
import { migrate } from "@jfrusher/knotwork";
import { expect, test } from "vitest";
import { readTimeline } from "@/lib/model/slices";
import { patchSection } from "./site";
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
