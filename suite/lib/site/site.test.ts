import { expect, test } from "vitest";
import { mergeCloudDocument, fingerprintParts } from "@/lib/documents/mergeCloudDocument";
import { hide, restore } from "@/lib/connector/contacts";
import { SECTION_IDS, addItem, dropItem, moveSection, patchItem, patchSection, readLook, readOurs, readSections, webLink, withLook, withOurs } from "./site";

const showing = (slice: unknown) => readSections(slice).filter((section) => section.on).map((section) => section.id);

test("a wedding that never touched its site starts with the usual sections, in a design", () => {
  expect(showing({})).toEqual(["day", "travel", "know", "gifts", "reply", "seats"]);
  expect(readLook({})).toBe("classic");
});

test("a section taken off keeps its words and its place for when it comes back", () => {
  const written = patchSection({}, "gifts", { text: "Having you there is plenty." });
  const off = patchSection(written, "gifts", { on: false });
  expect(showing(off)).toEqual(["day", "travel", "know", "reply", "seats"]);
  const back = patchSection(off, "gifts", { on: true });
  expect(showing(back)).toEqual(showing({}));
  expect(readSections(back)).toEqual(readSections(written));
});

test("moving steps past the sections that are off, and stops at the ends", () => {
  const down = moveSection({}, "travel", 1);
  expect(showing(down)).toEqual(["day", "know", "travel", "gifts", "reply", "seats"]);
  expect(showing(moveSection(down, "travel", -1))).toEqual(showing({}));
  expect(showing(moveSection({}, "day", -1))).toEqual(showing({}));
  expect(showing(moveSection({}, "seats", 1))).toEqual(showing({}));
});

test("the reply form is on the site whatever the file says", () => {
  expect(showing(patchSection({}, "reply", { on: false }))).toContain("reply");
});

test("a change keeps what this build cannot read, where it was", () => {
  const slice = {
    photo: "abc",
    order: ["day", "playlist", "gifts", "reply"],
    sections: { playlist: { songs: 3 }, day: { layout: "compact" }, gifts: { on: true, colour: "red" }, stay: { on: true, items: [{ title: "The Example Inn" }, null, { title: "The Other Inn" }] } },
  };
  const next = withLook(patchSection(slice, "gifts", { text: "Thank you" }), "script");
  expect(next).toEqual({ ...slice, look: "script", sections: { ...slice.sections, gifts: { on: true, colour: "red", text: "Thank you" } } });
  expect(readSections(next).find((section) => section.id === "stay")!.items.map((item) => item.title)).toEqual(["The Example Inn", "The Other Inn"]);
  expect(moveSection(slice, "gifts", -1)["order"]).toEqual(["gifts", "day", "playlist", "reply", "travel", "stay", "know", "story", "ask", "note", "seats"]);
});

test("an entry is changed and removed by its own place, past one that cannot be read", () => {
  const slice = { sections: { stay: { items: [null, { title: "The Example Inn" }, { title: "The Other Inn" }] } } };
  const [first] = readSections(slice).find((section) => section.id === "stay")!.items;
  expect(patchItem(slice, "stay", first!.at, { text: "Near" })).toEqual({ sections: { stay: { items: [null, { title: "The Example Inn", text: "Near" }, { title: "The Other Inn" }] } } });
  expect(dropItem(slice, "stay", first!.at)).toEqual({ sections: { stay: { items: [null, { title: "The Other Inn" }] } } });
});

test("two partners' first edits, to different sections, both stay", () => {
  const base = { event: {}, site: {} };
  const mine = { ...base, site: patchSection({}, "travel", { address: "Mill Lane" }) };
  const theirs = { ...base, site: patchSection({}, "gifts", { text: "Thank you" }) };
  const { raw, conflicts } = mergeCloudDocument(mine, theirs, fingerprintParts(base), () => undefined);
  expect(conflicts).toEqual([]);
  expect(raw["site"]).toEqual({ sections: { travel: { address: "Mill Lane" }, gifts: { text: "Thank you" } } });
});

test("a number Claude cannot see stays with its own person when another is taken off", () => {
  let slice: Record<string, unknown> = {};
  for (const [at, [title, text]] of [["Ann", "07700 900001"], ["Bea", "07700 900002"]].entries()) slice = patchItem(addItem(slice, "ask"), "ask", at, { title, text });
  const seen = hide(slice) as typeof slice;
  expect(JSON.stringify(seen)).not.toContain("07700");
  const [bea] = readSections(restore(dropItem(seen, "ask", 0), slice)).find((section) => section.id === "ask")!.items;
  expect(bea).toMatchObject({ title: "Bea", text: "07700 900002" });
});

test.each([null, 4, { sections: "no", order: 4 }, { order: [null, "gifts", "gifts"], sections: { gifts: { items: "no", heading: 9 }, day: null }, look: 7 }])("reads a damaged slice as sections it can draw (%j)", (slice) => {
  expect(readSections(slice).map((section) => section.id).sort()).toEqual([...SECTION_IDS].sort());
  expect(readLook(slice)).toBe("classic");
});

test("only a web address becomes a link", () => {
  expect(webLink("www.example.com/list")).toBe("https://www.example.com/list");
  expect(webLink("www.example.com:8443/stay")).toBe("https://www.example.com:8443/stay");
  expect(webLink(" https://example.com ")).toBe("https://example.com/");
  for (const typed of ["", "our list", "javascript:alert(1)", "javascript:1", "tel:07700900001", "data:text/html,x", "mailto:a@example.com", "bookings@example.com", "localhost"]) expect(webLink(typed)).toBeNull();
});

test("our style is a choice beside the three looks, and the look it had is there to go back to", () => {
  const ours = withOurs({ look: "script" });
  expect([readOurs(ours), readLook(ours)]).toEqual([true, "script"]);
  // Stored as false, so a partner's older copy does not bring it back.
  expect(withLook(ours, "modern")).toEqual({ look: "modern", ours: false });
  // Never chosen, nothing about it is stored.
  expect(withLook({}, "modern")).toEqual({ look: "modern" });
});
