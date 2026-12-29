import { PDFDocument } from "pdf-lib";
import { dietaryLabel, dietaryText, dietaryNeeds } from "@/lib/model/dietary";
import { guestName, isComing } from "@/lib/model/slices";
import type { Guest, Seating } from "@/lib/model/types";
import { embedFamily } from "@/lib/pdf/embedFonts";
import type { FontSource } from "@/lib/pdf/fontSource";
import { addSheet, hexColour } from "@/lib/pdf/page";
import { paginate } from "@/lib/pdf/table";
import { wrap } from "@/lib/pdf/text";
import { contentBox, PAGE_SIZES, ptToMm } from "@/lib/pdf/units";

interface SheetOptions {
  /** Listed apart: they have no seat to be found at. */
  eveningOnly: ReadonlySet<string>;
  fontSource: FontSource;
  coupleNames: string;
  generatedOn?: string;
}

const MARGIN_MM = 15;
const HEADER_MM = 16;
const FOOTER_MM = 10;
const BODY_PT = 10;
const LINE_MM = ptToMm(BODY_PT * 1.35);

/**
 * What the kitchen needs on paper: how many of each diet, then who, table by
 * table. Null when nobody has one. A guest with a diet and no seat is listed
 * too, since leaving them off is the one mistake this page must not make.
 */
export async function renderDietarySheet(guests: Record<string, Guest>, seating: Seating, options: SheetOptions): Promise<Uint8Array | null> {
  const eating = Object.values(guests).filter((guest) => guest.dietary && isComing(guest));
  if (eating.length === 0) return null;

  const pdf = await PDFDocument.create();
  const { regular, bold } = await embedFamily(pdf, await options.fontSource("Lato"));
  const size = PAGE_SIZES.A4;
  const box = contentBox(size, MARGIN_MM);

  const counts = new Map<string, number>();
  // Evening guests are named below, but get no plate.
  const plates = eating.filter((guest) => !options.eveningOnly.has(guest.id));
  for (const label of plates.flatMap((guest) => dietaryNeeds(guest).map(dietaryLabel))) counts.set(label, (counts.get(label) ?? 0) + 1);

  const seated = new Set<string>();
  const groups = Object.values(seating.tables)
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
    .map((table) => {
      const here = eating.filter((guest) => table.assignedGuestIds.includes(guest.id));
      for (const guest of here) seated.add(guest.id);
      return { title: table.label, here };
    });
  const rest = eating.filter((guest) => !seated.has(guest.id));
  const evening = options.eveningOnly;
  groups.push({ title: "Not seated yet", here: rest.filter((guest) => !evening.has(guest.id)) }, { title: "Evening only", here: rest.filter((guest) => evening.has(guest.id)) });

  // paginate never splits a block, so one longer than a page is cut here, by printed lines, and headed again.
  const room = box.heightMm - HEADER_MM - FOOTER_MM;
  const fit = Math.floor((room - 3) / LINE_MM);
  const block = (title: string, rows: string[]) => {
    const head = (text: string) => wrap(text, bold, BODY_PT + 2, box.widthMm).map((line) => ({ text: line, strong: true }));
    const body = rows.flatMap((row) => wrap(row, regular, BODY_PT, box.widthMm).map((text) => ({ text, strong: false })));
    const size = fit - head(`${title} (continued)`).length;
    return Array.from({ length: Math.ceil(body.length / size) }, (_, piece) => {
      const lines = [...head(piece === 0 ? title : `${title} (continued)`), ...body.slice(piece * size, (piece + 1) * size)];
      return { lines, heightMm: lines.length * LINE_MM + 3 };
    });
  };
  const blocks = [
    ...block("How many of each need. Some guests have more than one, so read each name too.", [...counts].map(([diet, n]) => `${diet}: ${n}`)),
    ...groups.flatMap((group) =>
      block(
        group.title,
        group.here.map((guest) => {
          const label = dietaryNeeds(guest).map(dietaryLabel).join(", ");
          const said = dietaryText(guest);
          return `${guestName(guest)} — ${said.toLowerCase() === label.toLowerCase() ? label : `${label}: ${said}`}`;
        }),
      ),
    ),
  ];

  const pages = paginate(blocks, room);
  pages.forEach((indices, pageIndex) => {
    const sheet = addSheet(pdf, size);
    sheet.text(options.coupleNames ? `For the kitchen — ${options.coupleNames}` : "For the kitchen", { xMm: box.xMm, yMm: box.yMm + 6, font: bold, sizePt: 14 });
    sheet.text(`Page ${pageIndex + 1} of ${pages.length}`, { xMm: box.xMm + box.widthMm, yMm: box.yMm + 6, font: regular, sizePt: 8, alignRight: true });
    sheet.line(box.xMm, box.yMm + 9, box.xMm + box.widthMm, box.yMm + 9, { widthPt: 1, colour: hexColour("#46617a") });

    let y = box.yMm + HEADER_MM;
    for (const index of indices) {
      const { lines, heightMm } = blocks[index]!;
      lines.forEach((line, i) => sheet.text(line.text, { xMm: box.xMm, yMm: y + LINE_MM * (i + 1), font: line.strong ? bold : regular, sizePt: line.strong ? BODY_PT + 2 : BODY_PT }));
      y += heightMm;
    }
    sheet.text(options.generatedOn ?? "", { xMm: box.xMm, yMm: size.heightMm - MARGIN_MM + 4, font: regular, sizePt: 8 });
  });

  return pdf.save();
}
