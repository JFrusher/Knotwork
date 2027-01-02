import { readFileSync } from "node:fs";
import zlib from "node:zlib";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { BUNDLED_FONTS } from "../../assets/fonts";
import { buildJob } from "../../core/job";
import { loadFont } from "../../core/text/measure";
import { defaultSheet } from "../../core/template/defaults";
import { makeResolveOptions } from "../../core/template/resolve";
import type { CardSpec, SheetSpec, Template } from "../../core/types";
import { mmToPt } from "../../core/units";
import design from "../../templates/place-card-banded.json";
import { renderPdf } from "./renderPdf";

const fonts = new Map(BUNDLED_FONTS.map((f) => [f.id, loadFont(f.id, f.family, new Uint8Array(readFileSync(`public/fonts/${f.file}`)))]));

/** A place card on a page of its own, as a print shop gets it. The design itself has no bleed. */
const sheet: SheetSpec = { ...defaultSheet(), page: "FIT", marginTopMm: 10, marginRightMm: 10, marginBottomMm: 10, marginLeftMm: 10, gapXMm: 0, gapYMm: 0, cropMarks: true, cutLines: false };
const job = buildJob({
  template: design.template as unknown as Template,
  card: design.card as unknown as CardSpec,
  sheet,
  rows: [{ "Full Name": "Alex Example" }],
  headers: ["Full Name"],
  resolve: makeResolveOptions(fonts),
});

/** Everything drawn, inflated. */
function drawn(bytes: Uint8Array): string {
  const raw = Buffer.from(bytes);
  const text = raw.toString("latin1");
  return [...text.matchAll(/stream\r?\n/g)]
    .map((m) => raw.subarray(m.index + m[0].length, text.indexOf("endstream", m.index)))
    .map((stream) => {
      try {
        return zlib.inflateSync(stream).toString("latin1");
      } catch {
        return "";
      }
    })
    .join("\n");
}

describe("a print-shop PDF", () => {
  it("fills the background out to 3mm past the cut", async () => {
    const { bytes } = await renderPdf({ sheets: job.sheets, fonts });
    // pdf-lib writes a rectangle as a path from its own corner to its size.
    expect(drawn(bytes)).toContain(`${mmToPt(91)} ${mmToPt(61)} l`);
  });

  it("carries the colour bands at the card's edges into the bleed", () => {
    const card = job.sheets[0]!.cards[0]!;
    const bands = card.scene.elements.filter((el) => el.kind === "rect");
    expect(Math.min(...bands.map((el) => el.y))).toBeCloseTo(card.origin.y - 3);
    expect(Math.max(...bands.map((el) => el.y + el.h))).toBeCloseTo(card.origin.y + 55 + 3);
    for (const band of bands) {
      expect(band.x).toBeCloseTo(card.origin.x - 3);
      expect(band.w).toBeCloseTo(91);
    }
  });

  it("says where to trim", async () => {
    const { bytes } = await renderPdf({ sheets: job.sheets, fonts });
    const page = (await PDFDocument.load(bytes)).getPage(0);
    expect(page.getTrimBox().width).toBeCloseTo(mmToPt(85));
    expect(page.getTrimBox().height).toBeCloseTo(mmToPt(55));
    expect(page.getBleedBox().width).toBeCloseTo(mmToPt(91));
    expect(page.getTrimBox().x).toBeCloseTo(mmToPt(10));
  });
});

describe("only a page of its own", () => {
  const band = (x: number, y: number) =>
    ({ ...design.template, elements: [{ id: "band", kind: "rect", x, y, w: 10, h: 10, rotationDeg: 0, z: 0, fillHex: "#000000", strokeHex: null, strokeWidthMm: 0, dashed: false }] }) as unknown as Template;
  const made = (template: Template, on: SheetSpec) =>
    buildJob({ template, card: design.card as unknown as CardSpec, sheet: on, rows: [{}], headers: [], resolve: makeResolveOptions(fonts) }).sheets;

  it("says where to trim: a lone card on A4 does not", async () => {
    const { bytes } = await renderPdf({ sheets: made(design.template as unknown as Template, defaultSheet()), fonts });
    const page = (await PDFDocument.load(bytes)).getPage(0);
    expect(page.getTrimBox()).toEqual(page.getMediaBox());
  });

  it.each([
    ["off the left", -20, 5],
    ["past the right", 90, 5],
  ])("never shrinks a box drawn %s of the card", (_, x, y) => {
    const card = made(band(x, y), defaultSheet())[0]!.cards[0]!;
    expect(card.scene.elements[0]!.w).toBeGreaterThanOrEqual(10);
  });
});
