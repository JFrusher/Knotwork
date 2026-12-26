import { readFileSync } from "node:fs";
import { ROOM_COLUMNS } from "../../state/fromRoom";
import { BOOKLET_COLUMNS } from "../../state/weddingFacts";
import { INSIDE_PAGE_COLUMN, PAGE_COLUMN, PAGE_ROLE_COLUMN } from "./booklet";
import { describe, expect, it } from "vitest";
import { BUNDLED_FONTS } from "../../assets/fonts";
import { parseCsv } from "@/lib/data/csv";
import { computeLayout } from "../geometry/pageLayout";
import { hasErrors, validateGeometry } from "../geometry/validate";
import { paginate } from "../imposition/paginate";
import { defaultCard, defaultSheet } from "../template/defaults";
import { makeResolveOptions } from "../template/resolve";
import { unboundTokens } from "../template/rebind";
import { fitText } from "../text/fit";
import { loadFont, type LoadedFont } from "../text/measure";
import { artefactsOf } from "./parts";
import { canRestyle, fromGallery, GALLERY, validateGalleryTemplate } from "./gallery";
import { SHELVES } from "../../ui/DesignsGallery";

/**
 * The gallery doubles as the test corpus (F2). Every shipped design is built
 * against the real fixture data with the real fitter — a template that no longer
 * renders fails here rather than on someone's card stock.
 */
const fonts = new Map<string, LoadedFont>(
  BUNDLED_FONTS.map((f) => [
    f.id,
    loadFont(f.id, f.family, new Uint8Array(readFileSync(`public/fonts/${f.file}`))),
  ]),
);
const resolveOptions = makeResolveOptions(fonts);
const csv = parseCsv(readFileSync("fixtures/guests-150.csv", "utf8"));
// What the room adds to every guest: the designs are written against it.
const headers = [...csv.headers, "Name", "Initial", "Place", "Couple", "Date", "Venue", "Time", "Household", "Household Family", "Address", "Addressee"];
const rows = csv.rows.map((row) => ({
  ...row,
  Name: `${row["First Name"]} ${row["Last Name"]}`,
  Initial: (row["Last Name"] ?? "").charAt(0).toUpperCase(),
  Place: row["Table"] ?? "",
  Couple: "Ada & Ben",
  Date: "Saturday 12 June 2027",
  Venue: "The Old Barn, Hampshire",
  Time: "2:00 pm",
  Household: `${row["First Name"]}, Grace, Tom and Beatrice ${row["Last Name"]}`,
  "Household Family": `The ${row["Last Name"]} family`,
  Address: "Flat 2, The Old Schoolhouse\n118 Kingsbridge Road\nLower Stretton\nNear Warrington\nCheshire\nWA4 4PG",
  Addressee: `The ${row["Last Name"]} family`,
}));

describe("the template gallery", () => {
  it("ships some", () => {
    expect(GALLERY.length).toBeGreaterThan(0);
  });

  it("has unique ids and names", () => {
    expect(new Set(GALLERY.map((t) => t.id)).size).toBe(GALLERY.length);
    expect(new Set(GALLERY.map((t) => t.name)).size).toBe(GALLERY.length);
  });

  it("validates every entry", () => {
    for (const entry of GALLERY) {
      expect([entry.id, validateGalleryTemplate(entry)]).toEqual([entry.id, null]);
    }
  });

  it("names only fonts that ship with Stationery", () => {
    // A gallery template referencing an uploaded font would be broken on arrival.
    for (const entry of GALLERY) {
      for (const el of entry.template.elements) {
        if (el.kind === "grid") expect([entry.id, fonts.has(el.headingFontId)]).toEqual([entry.id, true]);
        if (el.kind === "service") {
          for (const id of [el.heading.fontId, el.detail.fontId, el.words.fontId, el.congregationFontId]) {
            expect([entry.id, fonts.has(id)]).toEqual([entry.id, true]);
          }
        }
        if (el.kind !== "text" && el.kind !== "list" && el.kind !== "grid" && el.kind !== "room") continue;
        expect([entry.id, fonts.has(el.fontId)]).toEqual([entry.id, true]);
      }
    }
  });

  it("binds only to columns the room gives every card, or a booklet every page", () => {
    const pageColumns = [...BOOKLET_COLUMNS, PAGE_COLUMN, PAGE_ROLE_COLUMN, INSIDE_PAGE_COLUMN];
    for (const entry of GALLERY) {
      expect([entry.id, unboundTokens(entry.template, entry.booklet ? pageColumns : [...ROOM_COLUMNS])]).toEqual([entry.id, []]);
    }
  });

  it("produces a geometry the validator is happy with", () => {
    for (const entry of GALLERY) {
      const card = { ...defaultCard(), ...entry.card };
      expect([entry.id, hasErrors(validateGeometry(card, { ...defaultSheet(), ...entry.sheet }))]).toEqual([
        entry.id,
        false,
      ]);
    }
  });

  it.each(["invitation-classic", "invitation-modern", "invitation-script", "invitation-household", "invitation-household-modern", "invitation-household-script"])("prints two to a sheet: %s", (id) => {
    const entry = GALLERY.find((t) => t.id === id)!;
    expect(computeLayout({ ...defaultCard(), ...entry.card }, { ...defaultSheet(), ...entry.sheet }).perSheet).toBe(2);
  });

  it("still prints any card design tried after the landscape Invitation", () => {
    const invitation = GALLERY.find((t) => t.id === "invitation-classic")!;
    const tried = fromGallery(invitation, defaultCard(), defaultSheet(), headers);
    for (const entry of GALLERY.filter((t) => !t.booklet)) {
      const next = fromGallery(entry, tried.card, tried.sheet, headers);
      expect([entry.id, computeLayout(next.card, next.sheet).perSheet > 0]).toEqual([entry.id, true]);
    }
  });

  it("renders real cards from the fixture data", () => {
    for (const entry of GALLERY) {
      const card = { ...defaultCard(), ...entry.card };
      const artefacts = artefactsOf(entry.template, rows, headers);
      const { sheets } = paginate(entry.template, artefacts, card, { ...defaultSheet(), ...entry.sheet }, resolveOptions);

      const cards = sheets.flatMap((s) => s.cards);
      expect([entry.id, cards.length > 0]).toEqual([entry.id, true]);

      // Something must actually be on the card: an element list that resolves to
      // nothing is a blank sheet of expensive stock.
      const drew = cards[0]!.scene.elements.some(
        (el) => (el.kind === "text" && el.lines.length > 0) || el.kind !== "text",
      );
      expect([entry.id, drew]).toEqual([entry.id, true]);
    }
  });

  it("fits its text without falling to the floor", () => {
    // A shipped design that overflows on the sample data is a bad example.
    for (const entry of GALLERY) {
      const card = { ...defaultCard(), ...entry.card };
      const artefacts = artefactsOf(entry.template, rows, headers);
      const { warnings } = paginate(entry.template, artefacts, card, { ...defaultSheet(), ...entry.sheet }, resolveOptions);
      expect([entry.id, warnings.filter((w) => w.kind === "overflow")]).toEqual([entry.id, []]);
    }
  });
});

describe("what Designs offers", () => {
  const design = (id: string) => GALLERY.find((g) => g.id === id)!;

  it("puts every design on one shelf", () => {
    const shelved = SHELVES.flatMap((shelf) => shelf.kinds);
    expect([...shelved].sort()).toEqual([...new Set(GALLERY.map((g) => g.kind))].sort());
  });

  it("never offers to turn place cards into a floor plan", () => {
    const placeCards = { designId: "place-card-classic", booklet: null };
    expect(GALLERY.filter((g) => canRestyle(g, placeCards)).map((g) => g.id)).toEqual(["place-card-banded", "place-card-classic", "place-card-corners", "place-card-modern", "place-card-script"]);
  });

  it("restyles one order of service as another, and a blank piece as any card", () => {
    const classic = design("order-of-service-classic");
    expect(canRestyle(design("order-of-service-modern"), { designId: classic.id, booklet: classic.booklet! })).toBe(true);
    expect(canRestyle(design("floor-plan"), { designId: null, booklet: null })).toBe(true);
    expect(canRestyle(classic, { designId: null, booklet: null })).toBe(false);
  });
});

describe("validateGalleryTemplate", () => {
  const good = () => structuredClone(GALLERY[0]!) as unknown as Record<string, unknown>;

  it("names the field that is wrong", () => {
    expect(validateGalleryTemplate({ ...good(), format: "nope" })).toBe("format");
    expect(validateGalleryTemplate({ ...good(), version: 99 })).toBe("version");
    expect(validateGalleryTemplate({ ...good(), name: "" })).toBe("name");
    expect(validateGalleryTemplate(null)).toBe("not an object");
  });

  it("rejects a design with no elements, which would print blank cards", () => {
    const empty = { ...good(), template: { elements: [], backgroundHex: null } };
    expect(validateGalleryTemplate(empty)).toBe("template.elements");
  });

  it("names the offending element and field", () => {
    const entry = good();
    const template = entry["template"] as { elements: Record<string, unknown>[] };
    const broken = {
      ...entry,
      template: { ...template, elements: [{ ...template.elements[0], x: "8" }] },
    };
    expect(validateGalleryTemplate(broken)).toBe("template.elements[0].x");
  });
});

describe("the household invitation", () => {
  it.each([
    ["a family of three", "The Morgan family", "Alex, Helen and David Morgan"],
    ["a family of seven", "The Delacroix-Hall family", "Alexander, Bartholomew, Christina, Dominic, Evangeline, Frederick and Georgina Delacroix-Hall"],
  ])("puts the family name over everyone's names for %s", (_what, family, everyone) => {
    const entry = GALLERY.find((e) => e.id === "invitation-household")!;
    const el = entry.template.elements.find((e) => e.id === "household");
    if (el?.kind !== "text") throw new Error("The household line is missing.");
    const out = fitText(fonts.get(el.fontId)!, { ...el, text: `${family}\n${everyone}`, boxWMm: el.w, boxHMm: el.h });
    expect(out.lines).toEqual([family, everyone]);
    expect(out.overflowed).toBe(false);
  });
});
