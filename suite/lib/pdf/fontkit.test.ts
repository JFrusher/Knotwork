import { readdirSync, readFileSync } from "node:fs";
import plainFontkit from "@pdf-lib/fontkit";
import { decodePDFRawStream, PDFDict, PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { expect, it } from "vitest";
import { loadFont } from "@/apps/stationery/core/text/measure";
import { embedFonts } from "@/apps/stationery/render/pdf/embedFonts";

const WORDS = "Alex Morgan & Sam Whitlock, Top table 12";

/** The font file a PDF carries, once the PDF has been saved. */
async function embedded(doc: PDFDocument): Promise<Uint8Array> {
  const saved = await PDFDocument.load(await doc.save());
  for (const [, object] of saved.context.enumerateIndirectObjects()) {
    const file = object instanceof PDFDict && object.lookup(PDFName.of("FontFile2"));
    if (file instanceof PDFRawStream) return decodePDFRawStream(file).decode();
  }
  throw new Error("The PDF carries no font.");
}

it.each(readdirSync("public/fonts").filter((f) => f.endsWith(".ttf")))(
  "%s prints every letter in the shape it was drawn",
  async (file) => {
    const data = new Uint8Array(readFileSync(`public/fonts/${file}`));
    const doc = await PDFDocument.create();
    const { fonts, notSubset } = await embedFonts(doc, [loadFont("f", "F", data)]);
    expect(notSubset).toEqual([]);

    const font = fonts.get("f")!;
    doc.addPage().drawText(WORDS, { font });
    const codes = font.encodeText(WORDS).asString().match(/.{4}/g)!;
    const printed = plainFontkit.create(await embedded(doc));
    const drawn = plainFontkit.create(data).layout(WORDS).glyphs;

    const broken = drawn.filter(
      (glyph, i) => printed.getGlyph(parseInt(codes[i], 16)).path.toSVG() !== glyph.path.toSVG(),
    );
    expect(broken.map((glyph) => String.fromCodePoint(...glyph.codePoints))).toEqual([]);
  },
);
