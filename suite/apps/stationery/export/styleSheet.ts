import type { Knotwork } from "@jfrusher/knotwork";
import { PDFDocument } from "pdf-lib";
import { embedFamily } from "@/lib/pdf/embedFonts";
import { addSheet, hexColour } from "@/lib/pdf/page";
import { wrap } from "@/lib/pdf/text";
import { PAGE_SIZES, mmToPt, ptToMm } from "@/lib/pdf/units";
import { LOOK_NAMES } from "@/lib/site/site";
import { COLOURS, LETTERING } from "@/lib/style/kit";
import { paletteOf, type Style } from "@/lib/style/style";
import { say, wordsOf } from "@/lib/words/words";
import { BUNDLED_FONTS } from "../assets/fonts";
import { GALLERY } from "../core/data/gallery";
import { missingGlyphs } from "../core/text/glyphs";
import type { LoadedFont } from "../core/text/measure";
import { renderPdf } from "../render/pdf/renderPdf";
import { ROOM_COLUMNS } from "../state/fromRoom";
import { galleryPreview } from "../state/galleryPreview";
import { roomScene } from "../state/roomScene";
import { bookletFacts } from "../state/weddingFacts";

const LEFT_MM = 16;
const COLUMN_MM = 82;
const CARD_X_MM = 108;
const CARD_Y_MM = 24;
const CARD_W_MM = 86;
const EDGE = hexColour("#b8b4ad");

/**
 * "Our style" on one A4 page, to send to a florist, caterer or printer: the
 * colours with their codes, the fonts, and an invitation drawn in them. The
 * card is addressed to "you": no guest goes to a supplier.
 */
export async function styleSheet(doc: Knotwork, style: Style, fonts: Map<string, LoadedFont>): Promise<Uint8Array> {
  const facts = bookletFacts(doc);
  const names = facts["Couple"] || "Our wedding";
  const lettering = LETTERING[style.lettering];
  const palette = paletteOf(style);
  const theirs = (text: string) => say(text, wordsOf(doc.event));
  // A face with no letter for a name draws a blank or a box, and nobody would know until the florist did.
  for (const id of [lettering.heading, lettering.body]) {
    const { missing } = missingGlyphs(fonts.get(id)!, `${names}${facts["Venue"]}`);
    if (missing.length > 0) throw new Error(`${fonts.get(id)!.family} cannot print ${missing.join(" ")}. Choose another lettering.`);
  }

  const invitation = GALLERY.find((entry) => entry.kind === "invitation" && entry.layout === style.layout)!;
  const guest = { ...Object.fromEntries(ROOM_COLUMNS.map((column) => [column, ""])), ...facts, "Known As": "you" };
  const card = galleryPreview(invitation, doc, fonts, roomScene(doc), style, guest);
  const sample = await renderPdf({ sheets: [card], fonts });

  const pdf = await PDFDocument.create();
  pdf.setTitle(`Our style: ${names}`);
  const face = async (id: string) => (await embedFamily(pdf, { family: id, data: fonts.get(id)!.data })).regular;
  const heading = await face(lettering.heading);
  const body = await face(lettering.body);
  const sheet = addSheet(pdf, PAGE_SIZES.A4);
  const ink = hexColour(palette.text);
  let y = 16;

  /** Words down the left column, wrapped to it. */
  const write = (text: string, font: typeof body, sizePt: number) => {
    for (const line of wrap(text, font, sizePt, COLUMN_MM)) {
      y += ptToMm(sizePt * 1.35);
      sheet.text(line, { xMm: LEFT_MM, yMm: y, font, sizePt, colour: ink });
    }
  };
  /** A box with an edge, or a white one would not show. */
  const box = (x: number, top: number, w: number, h: number, hex: string) => {
    sheet.rect(x - 0.3, top - 0.3, w + 0.6, h + 0.6, { colour: EDGE });
    sheet.rect(x, top, w, h, { colour: hexColour(hex) });
  };

  write("Our style", heading, 34);
  write([names, facts["Date"]].filter(Boolean).join(", "), body, 12);

  y += 8;
  write(theirs(typeof style.colours === "string" ? `Colours: ${COLOURS[style.colours].title}` : "Colours: our own"), heading, 18);
  const swatches: [string, string][] = [
    // Theirs exactly as picked: the palette may darken the main one for words.
    ...(typeof style.colours === "string" ? [] : ([["Our main colour", style.colours.main], ["Our second colour", style.colours.second]] as [string, string][])),
    ["Page", palette.ground],
    ["Panel", palette.panel],
    ["Main text", palette.text],
    ["Quiet text", palette.quiet],
    ["Accent", palette.accent],
    ["Lines and shapes", palette.line],
  ];
  for (const [job, hex] of swatches) {
    y += 3;
    box(LEFT_MM, y, 20, 10, hex);
    sheet.text(theirs(job), { xMm: LEFT_MM + 25, yMm: y + 4, font: body, sizePt: 11, colour: ink });
    sheet.text(hex.toUpperCase(), { xMm: LEFT_MM + 25, yMm: y + 9, font: body, sizePt: 11, colour: ink });
    y += 10;
  }

  const fontName = (id: string) => BUNDLED_FONTS.find((font) => font.id === id)!.label;
  y += 8;
  write("Lettering", heading, 18);
  write(`Names and headings: ${fontName(lettering.heading)}`, body, 11);
  write(names, heading, 20);
  write(`Everything else: ${fontName(lettering.body)}`, body, 11);
  write("ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789", body, 11);
  y += 6;
  write(`Layout: ${LOOK_NAMES[style.layout]}`, body, 11);

  const [drawn] = await pdf.embedPdf(sample.bytes);
  const heightMm = (CARD_W_MM * card.pageHeightMm) / card.pageWidthMm;
  box(CARD_X_MM, CARD_Y_MM, CARD_W_MM, heightMm, "#ffffff");
  sheet.page.drawPage(drawn!, { x: mmToPt(CARD_X_MM), y: mmToPt(PAGE_SIZES.A4.heightMm - CARD_Y_MM - heightMm), width: mmToPt(CARD_W_MM), height: mmToPt(heightMm) });

  return pdf.save();
}
