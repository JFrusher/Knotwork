import { describe, expect, it } from "vitest";
import type { Knotwork } from "@jfrusher/knotwork";
import { roomRows, withMerges } from "./fromRoom";
import { artefactsOf } from "../core/data/parts";
import { GALLERY } from "../core/data/gallery";
import { paginate, sheetCountFor } from "../core/imposition/paginate";
import { defaultCard, defaultSheet } from "../core/template/defaults";
import { makeResolveOptions } from "../core/template/resolve";

const guest = (id: string, firstName: string, more: object = {}) => ({
  id,
  firstName,
  lastName: "Byron",
  dietaryTags: [],
  dietaryNotes: "",
  rsvpStatus: "attending",
  entree: "",
  ...more,
});

const doc = {
  event: { partners: ["Ada", "Ben"] },
  guests: {
    ada: guest("ada", "Ada", { familyId: "f", postalAddress: "8 Orchard Road\nBath BA1 2AB" }),
    tom: guest("tom", "Tom", { familyId: "f" }),
    jo: guest("jo", "Jo"),
  },
  seating: { families: { f: { id: "f", name: "Byron", memberIds: ["ada", "tom"] } } },
} as unknown as Knotwork;

const design = GALLERY.find((entry) => entry.id === "address-label")!;

describe("address labels", () => {
  it("prints one label for each household that has an address, and none for the rest", () => {
    const room = roomRows(doc);
    const labels = artefactsOf(design.template, room.rows, room.headers, room.rowIds);
    expect(labels.map((label) => [label.row["Household Family"], label.row["Address"]])).toEqual([
      ["The Byron family", "8 Orchard Road\nBath BA1 2AB"],
    ]);
  });

  it("keeps one address on a card two households share", () => {
    const merges = withMerges(roomRows(doc), { both: ["ada", "jo"] }, {});
    const labels = artefactsOf(design.template, merges.rows, roomRows(doc).headers, merges.rowIds);
    expect(labels.map((label) => label.row["Address"])).toEqual(["8 Orchard Road\nBath BA1 2AB"]);
  });

  it("leaves the used positions of a part sheet empty, and counts the extra sheet", () => {
    const card = { ...defaultCard(), ...design.card };
    const sheet = { ...defaultSheet(), ...design.sheet };
    const artefacts = artefactsOf(design.template, roomRows(doc).rows, roomRows(doc).headers);
    const { sheets } = paginate(design.template, artefacts, card, sheet, makeResolveOptions(new Map()), { skip: 21 });
    expect(sheets.map((s) => s.cards.length)).toEqual([0, 1]);
    expect(sheetCountFor(1, card, sheet, 21)).toBe(2);
  });

  it("gives two families of one name a label each, when each has two people on one card", () => {
    const smith = (id: string, familyId: string, postalAddress: string) => guest(id, id, { familyId, lastName: "Smith", postalAddress });
    const two = {
      event: { partners: ["Ada", "Ben"] },
      guests: { a: smith("a", "f", "1 High Street"), b: smith("b", "f", "1 High Street"), c: smith("c", "g", "2 Low Road"), d: smith("d", "g", "2 Low Road") },
      seating: { families: { f: { id: "f", name: "Smith", memberIds: ["a", "b"] }, g: { id: "g", name: "Smith", memberIds: ["c", "d"] } } },
    } as unknown as Knotwork;
    const room = roomRows(two);
    const merges = withMerges(room, { one: ["a", "b"], two: ["c", "d"] }, {});
    const labels = artefactsOf(design.template, merges.rows, room.headers, merges.rowIds);
    expect(labels.map((label) => label.row["Address"])).toEqual(["1 High Street", "2 Low Road"]);
  });
});
