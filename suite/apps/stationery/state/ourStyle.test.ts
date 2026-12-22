import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { COLOUR_IDS, COLOURS, LETTERING, LETTERING_IDS } from "@/lib/style/kit";
import type { Style } from "@/lib/style/style";
import { LOOKS } from "@/lib/site/site";
import { BUNDLED_FONTS } from "../assets/fonts";
import { bookletRows } from "../core/data/booklet";
import { fromGallery, GALLERY } from "../core/data/gallery";
import { artefactsOf } from "../core/data/parts";
import { paginate } from "../core/imposition/paginate";
import { contrastIssues } from "../core/print/contrast";
import { defaultCard, defaultSheet } from "../core/template/defaults";
import { makeResolveOptions } from "../core/template/resolve";
import { loadFont } from "../core/text/measure";
import type { TextElement } from "../core/types";
import { inStyle, putOn, takeOff, takesStyle } from "./ourStyle";
import { ROOM_COLUMNS } from "./fromRoom";
import { BOOKLET_COLUMNS } from "./weddingFacts";

vi.stubGlobal("indexedDB", undefined);
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { useStationery } = await import("./store");

const NAVY: Style = { colours: "navy", lettering: "bold", layout: "modern" };
const stationery = () => useStationery.getState();
const wedding = () => useKnotworkStore.getState();
const box = (id: string) => stationery().template.elements.find((el) => el.id === id) as TextElement;
const first = () => stationery().pieceId;
const design = (id: string) => GALLERY.find((entry) => entry.id === id)!;

beforeEach(() => {
  const raw = emptyKnotwork();
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
  wedding().setSlice("style", NAVY, { label: "our style" });
  stationery().clearAll();
});

describe("a piece in Our style", () => {
  it("takes the style, and one of its own look does not", () => {
    stationery().addFromGallery(design("invitation-classic"));
    expect(box("couple")).toMatchObject({ fontId: "great-vibes", colorHex: "#2b2620" });
    stationery().setOurs([first()], true);
    expect(box("couple")).toMatchObject({ fontId: "playfair", colorHex: COLOURS.navy.text });
    expect(stationery().designId).toBe("invitation-modern");
  });

  it("follows every change of the style, and its undo, without a card being written", () => {
    stationery().addFromGallery(design("invitation-classic"), true);
    const stored = wedding().raw["stationery"];
    wedding().setSlice("style", { colours: "sage", lettering: "flowing", layout: "script" }, { label: "our style" });
    expect(stationery().designId).toBe("invitation-script");
    expect(box("couple")).toMatchObject({ fontId: "great-vibes", colorHex: COLOURS.sage.accent });
    wedding().undo();
    expect(stationery().designId).toBe("invitation-modern");
    expect(wedding().raw["stationery"]).toEqual(stored);
  });

  it("goes back to exactly the look it had", () => {
    stationery().addFromGallery(design("save-the-date"));
    stationery().updateElement("couple", { colorHex: "#ff0000", x: 3 });
    const { card, sheet, template, designId } = stationery();
    stationery().setOurs([first()], true);
    expect(box("couple").colorHex).toBe("#ff0000");
    stationery().setOurs([first()], false);
    expect(stationery()).toMatchObject({ card, sheet, template, designId, currentLook: null });
  });

  it("carries words, a colour set by hand, an added picture and a box taken off through a change of layout and back", () => {
    stationery().addFromGallery(design("invitation-classic"), true);
    stationery().updateElement("host", { template: "With their parents" });
    stationery().updateElement("venue", { colorHex: "#ff0000" });
    stationery().removeElement("reply-code");
    stationery().addElement("image");
    const picture = stationery().selectedId!;
    wedding().setSlice("style", { ...NAVY, layout: "script" }, { label: "our style" });
    expect(box("host").template).toBe("With their parents");
    expect(box("venue").colorHex).toBe("#ff0000");
    expect(box("reply-code")).toBeUndefined();
    expect(box(picture).kind).toBe("image");
    // The invitation's own line breaks belong to its layout.
    expect(box("invite").template).toBe((design("invitation-script").template.elements.find((el) => el.id === "invite") as TextElement).template);
    stationery().setOurs([first()], false);
    expect(box("host").template).toBe("With their parents");
    expect(box(picture).kind).toBe("image");
    expect(box("venue").colorHex).toBe("#2b2620");
  });

  it("keeps a colour changed by hand when the style changes, and lets the rest follow", () => {
    stationery().addFromGallery(design("table-card"), true);
    stationery().updateElement("table", { colorHex: "#00aa00" });
    wedding().setSlice("style", { ...NAVY, colours: "burgundy" }, { label: "our style" });
    expect(box("table")).toMatchObject({ colorHex: "#00aa00", fontId: "playfair" });
    expect(stationery().template.backgroundHex).toBe(COLOURS.burgundy.ground);
    stationery().setBackground(null);
    wedding().setSlice("style", NAVY, { label: "our style" });
    expect(stationery().template.backgroundHex).toBeNull();
  });

  it("puts on the cards every wedding starts with, whose boxes have names of their own", () => {
    const [name] = stationery().template.elements as TextElement[];
    stationery().updateElement(name!.id, { template: "{{First Name}}" });
    stationery().setOurs([first()], true);
    expect(stationery().template.elements.map((el) => el.id).sort()).toEqual(["band", "dietary", "name", "table"]);
    expect(box("name")).toMatchObject({ template: "{{First Name}}", fontId: "playfair", colorHex: COLOURS.navy.text });
    expect(box("table")).toMatchObject({ fontId: "lato", colorHex: COLOURS.navy.quiet });
    stationery().setOurs([first()], false);
    expect((stationery().template.elements[0] as TextElement).template).toBe("{{First Name}}");
    expect(stationery().template.elements.map((el) => el.kind)).toEqual(["text", "text", "icon"]);
  });

  it("is put on every piece at once, as one undo, and leaves what has no style to take", () => {
    stationery().addFromGallery(design("service-dockets"));
    stationery().addFromGallery(design("table-menu"));
    stationery().setOurs(stationery().pieces.map((p) => p.id), true);
    expect(stationery().pieces.map((p) => p.ours)).toEqual([true, false, true]);
    wedding().undo();
    expect(stationery().pieces.map((p) => p.ours)).toEqual([false, false, false]);
  });

  it("is still itself after the wedding is saved and opened again", () => {
    stationery().addFromGallery(design("invitation-classic"), true);
    const raw = JSON.parse(JSON.stringify(wedding().raw)) as Record<string, unknown>;
    useKnotworkStore.setState({ raw, doc: migrate(raw) });
    expect(stationery().designProblem).toBeNull();
    stationery().setOurs(["invitation-classic"], false);
    expect(stationery().designId).toBe("invitation-classic");
    expect(box("couple").fontId).toBe("great-vibes");
  });
});

describe("every design in every style", () => {
  const fonts = new Map(BUNDLED_FONTS.map((f) => [f.id, loadFont(f.id, f.family, new Uint8Array(readFileSync(`public/fonts/${f.file}`)))]));
  const styled = GALLERY.filter(takesStyle);
  const wear = (id: string, style: Style) => {
    const entry = design(id);
    return inStyle(putOn({ ...fromGallery(entry, defaultCard(), defaultSheet(), [...(entry.booklet ? BOOKLET_COLUMNS : ROOM_COLUMNS)]), currentLook: null }), style);
  };

  it("is all of them but the kitchen's", () => {
    expect(GALLERY.filter((entry) => !takesStyle(entry)).map((entry) => entry.id)).toEqual(["service-dockets"]);
  });

  it("leaves no colour or font of the design's own", () => {
    for (const { id } of styled) {
      const { template } = wear(id, NAVY);
      const { title: _title, ...palette } = COLOURS.navy;
      const allowed = new Set<unknown>([...Object.values(palette), ...Object.values(LETTERING.bold)]);
      const strays = JSON.stringify(template.elements.map(({ roles: _roles, ...el }) => el)).match(/"\w*(?:Hex|FontId|fontId)":"[^"]+"/g)!.filter((pair) => !allowed.has(JSON.parse(`{${pair}}`)[pair.split('"')[1]!]));
      expect([id, strays]).toEqual([id, []]);
    }
  });

  it("can be read on its own background", () => {
    for (const { id } of styled) {
      for (const colours of COLOUR_IDS) {
        const { template } = wear(id, { ...NAVY, colours });
        const words = template.elements.filter((el) => el.kind !== "rect" && el.kind !== "line" && el.kind !== "room");
        expect([id, colours, contrastIssues(words, template.backgroundHex ?? "#ffffff")]).toEqual([id, colours, []]);
      }
    }
  });

  it.each(LETTERING_IDS)("fits long names, in %s", (lettering) => {
    const row = {
      ...Object.fromEntries(ROOM_COLUMNS.map((column) => [column, ""])),
      "First Name": "Bartholomew", "Last Name": "Featherstonehaugh", Name: "Bartholomew Featherstonehaugh", "Known As": "Bartholomew Featherstonehaugh",
      Table: "Table 12", Place: "Table 12", Couple: "Alexandrina & Maximilian", Date: "Wednesday 22 September 2027", Venue: "The Old Granary at Bishopstone", Time: "2:30 pm",
      Household: "Bartholomew, Grace, Tom and Beatrice Featherstonehaugh", Page: "2",
    };
    for (const { id, booklet } of styled) {
      for (const layout of LOOKS) {
        const { template, card, sheet } = wear(id, { ...NAVY, lettering, layout });
        const rows = booklet ? bookletRows({ Couple: row.Couple, Date: row.Date, Venue: row.Venue } as never, 1).rows : [row];
        const { warnings } = paginate(template, artefactsOf(template, rows, Object.keys(rows[0]!)), card, sheet, makeResolveOptions(fonts));
        const text = warnings.filter((w) => w.kind === "overflow" || w.kind === "missing-font");
        expect([id, layout, text.map((w) => w.detail)]).toEqual([id, layout, []]);
      }
    }
  });
});
