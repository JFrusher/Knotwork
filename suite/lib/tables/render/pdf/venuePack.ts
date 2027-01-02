import { degrees, PDFDocument, rgb, type PDFFont } from "pdf-lib";
import { BRINGS, type SetupItem, type TableSetup } from "@/lib/model/types";
import { embedFamily } from "@/lib/pdf/embedFonts";
import type { FontSource } from "@/lib/pdf/fontSource";
import { addSheet, hexColour, type Colour, type Sheet } from "@/lib/pdf/page";
import { paginate } from "@/lib/pdf/table";
import { measureMm, truncate, wrap } from "@/lib/pdf/text";
import { mmToPt, PAGE_SIZES, type PageSize } from "@/lib/pdf/units";
import { CLOTH, KINDS } from "../../kinds";
import { placesAround } from "../../places";
import { needs } from "../../needs";
import { allNeeds, alike, BROUGHT_BY, placesAt, setupsInUse, type Alike, type VenueSheet, type VenueTable } from "../../sheet";
import { CHAIR, itemStrokes, tableBounds, tablePath, type Stroke, type TableShape } from "../../shapes";

interface VenuePackOptions {
  fontSource: FontSource;
  generatedOn?: string;
}

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
}

interface Box {
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

const MARGIN = 15;
const PORTRAIT = PAGE_SIZES.A4;
const LANDSCAPE: PageSize = { widthMm: PORTRAIT.heightMm, heightMm: PORTRAIT.widthMm };
const INK = hexColour("#4a4744");
const MUTED = hexColour("#706d69");
const RULE = hexColour("#d9d6d0");
const ACCENT = hexColour("#46617a");
const SEAT = "#eceae6";
/** Kept clear at each side of a drawing for the names of what is in it. */
const NAMES_MM = 36;

/** Where a drawing's 0,0 is on the page, how big a centimetre is there, and how far it is turned (degrees, clockwise). */
interface Frame {
  xMm: number;
  yMm: number;
  mmPerCm: number;
  turn: number;
}

/** The frame of something standing at x,y in another, turned a further `turn`. */
function within(frame: Frame, x: number, y: number, turn = 0): Frame {
  const angle = (frame.turn * Math.PI) / 180;
  return {
    xMm: frame.xMm + (x * Math.cos(angle) - y * Math.sin(angle)) * frame.mmPerCm,
    yMm: frame.yMm + (x * Math.sin(angle) + y * Math.cos(angle)) * frame.mmPerCm,
    mmPerCm: frame.mmPerCm,
    turn: frame.turn + turn,
  };
}

/** The frame that fits a box of centimetres, centred, into a box on the page. */
function fit(view: { x: number; y: number; width: number; height: number }, box: Box): Frame {
  const mmPerCm = Math.min(box.widthMm / view.width, box.heightMm / view.height);
  return {
    xMm: box.xMm + box.widthMm / 2 - (view.x + view.width / 2) * mmPerCm,
    yMm: box.yMm + box.heightMm / 2 - (view.y + view.height / 2) * mmPerCm,
    mmPerCm,
    turn: 0,
  };
}

/** What is left of a box below its first `mm`. */
const lower = (box: Box, mm: number): Box => ({ ...box, yMm: box.yMm + mm, heightMm: box.heightMm - mm });

const paint = ({ r, g, b }: Colour) => rgb(r, g, b);

function draw(sheet: Sheet, frame: Frame, strokes: Stroke[], fill: string, linePt = 0.5) {
  const scale = mmToPt(frame.mmPerCm);
  for (const { d, detail } of strokes) {
    sheet.page.drawSvgPath(d, {
      x: mmToPt(frame.xMm),
      y: mmToPt(sheet.size.heightMm - frame.yMm),
      scale,
      rotate: degrees(-frame.turn),
      borderColor: paint(INK),
      // pdf-lib scales the line with the drawing.
      borderWidth: linePt / scale,
      ...(detail ? { borderOpacity: 0.45 } : { color: paint(hexColour(fill)) }),
    });
  }
}

const drawItem = (sheet: Sheet, frame: Frame, item: SetupItem, y: number) =>
  draw(sheet, within(frame, item.x, y, item.turn), itemStrokes(item), item.colour || KINDS[item.kind].colour, 0.4);

/** A table with its chairs and, when it is given, everything laid on it. */
function drawTable(sheet: Sheet, frame: Frame, table: TableShape, setup: TableSetup | null, linePt = 0.5) {
  const places = placesAround(table).map((place) => within(frame, place.x, place.y, place.turn));
  for (const place of places) draw(sheet, place, CHAIR, SEAT, linePt);
  draw(sheet, frame, [{ d: tablePath(table) }], setup?.cloth || CLOTH, linePt);
  if (!setup) return;
  for (const item of setup.middle) drawItem(sheet, frame, item, item.y);
  for (const place of places) for (const item of setup.place) drawItem(sheet, place, item, -item.y);
}

function centred(sheet: Sheet, value: string, xMm: number, yMm: number, font: PDFFont, sizePt: number, colour = INK) {
  sheet.text(value, { xMm: xMm - measureMm(value, font, sizePt) / 2, yMm, font, sizePt, colour });
}

/** Names each thing in a drawing down its two sides, with a line to it. `up` is -1 at a place, where `y` runs up the page. */
function callouts(sheet: Sheet, frame: Frame, items: SetupItem[], up: 1 | -1, box: Box, fonts: Fonts) {
  const sides: Record<"left" | "right", { name: string; xMm: number; yMm: number }[]> = { left: [], right: [] };
  // The ones well to a side first, so that what stands in the middle evens the two up.
  for (const item of [...items].sort((a, b) => Math.abs(b.x) - Math.abs(a.x))) {
    const side = item.x < -1 ? "left" : item.x > 1 ? "right" : sides.left.length <= sides.right.length ? "left" : "right";
    // To its near edge, so that a napkin on a plate and the plate each get a point of their own.
    const angle = (item.turn * Math.PI) / 180;
    const reach = Math.abs((item.width / 2) * Math.cos(angle)) + Math.abs((item.height / 2) * Math.sin(angle));
    const { xMm, yMm } = within(frame, item.x + (side === "left" ? -1 : 1) * reach * 0.85, up * item.y);
    sides[side].push({ name: item.name || KINDS[item.kind].name, xMm, yMm });
  }
  for (const side of ["left", "right"] as const) {
    const marks = sides[side].sort((a, b) => a.yMm - b.yMm);
    const left = side === "left";
    const gap = Math.min(9, box.heightMm / Math.max(1, marks.length));
    const middle = marks.reduce((sum, mark) => sum + mark.yMm, 0) / Math.max(1, marks.length);
    const tall = gap * (marks.length - 1);
    const top = Math.max(box.yMm + 2, Math.min(middle - tall / 2, box.yMm + box.heightMm - tall));
    const edge = left ? box.xMm + NAMES_MM : box.xMm + box.widthMm - NAMES_MM;
    marks.forEach((mark, i) => {
      const y = top + i * gap;
      sheet.text(truncate(mark.name, fonts.regular, 9, NAMES_MM - 3), { xMm: left ? edge - 1.5 : edge + 1.5, yMm: y + 1.1, font: fonts.regular, sizePt: 9, colour: INK, alignRight: left });
      sheet.line(edge, y, mark.xMm, mark.yMm, { widthPt: 0.4, colour: ACCENT });
      sheet.page.drawCircle({ x: mmToPt(mark.xMm), y: mmToPt(sheet.size.heightMm - mark.yMm), size: 1.3, color: paint(ACCENT) });
    });
  }
}

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
/** "Table 1, Table 2 and Table 3". */
const listed = (tables: VenueTable[]) => new Intl.ListFormat("en-GB").format(tables.map((table) => table.label));
const kindOf = (group: Alike) => `${group.kind}, ${group.size}, ${count(group.places, "place")}`;
const tenth = (n: number) => Math.round(n * 10) / 10;

/** "2027-06-12" as "12 June 2027", whatever the time zone. */
const longDate = (date: string) => (date ? new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "");

/**
 * One document for the venue: the room with every table in it, each size and
 * type of table and how many, how each is laid with everything named, and what
 * is needed in all.
 */
export async function renderVenuePack(venue: VenueSheet, options: VenuePackOptions): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const fonts = await embedFamily(pdf, await options.fontSource("Lato"));
  const { regular, bold } = fonts;
  const pages: Sheet[] = [];

  /** A new page with its heading, and the box left under it. */
  const page = (title: string, under: string, size: PageSize = PORTRAIT): { sheet: Sheet; box: Box } => {
    const sheet = addSheet(pdf, size);
    pages.push(sheet);
    const widthMm = size.widthMm - MARGIN * 2;
    sheet.text(truncate(title, bold, 16, widthMm), { xMm: MARGIN, yMm: MARGIN + 5, font: bold, sizePt: 16, colour: INK });
    sheet.line(MARGIN, MARGIN + 8, MARGIN + widthMm, MARGIN + 8, { widthPt: 1, colour: ACCENT });
    let y = MARGIN + 14;
    // Two lines is every table by name at most weddings; more would push the drawings off the page.
    for (const line of under ? wrap(under, regular, 10, widthMm).slice(0, 2) : []) {
      sheet.text(line, { xMm: MARGIN, yMm: y, font: regular, sizePt: 10, colour: MUTED });
      y += 5;
    }
    return { sheet, box: { xMm: MARGIN, yMm: y, widthMm, heightMm: size.heightMm - MARGIN - 4 - y } };
  };

  /** Rows under headings, below `after` where they all fit there, else over as many pages as they take. Widths are shares of the page. */
  const table = (title: string, under: string, columns: { head: string; width: number; number?: true }[], rows: string[][], after?: { sheet: Sheet; box: Box }) => {
    const fits = after && after.box.heightMm > rows.length * 7 + 24;
    if (fits) after.sheet.text(title, { xMm: MARGIN, yMm: after.box.yMm + 10, font: bold, sizePt: 12, colour: INK });
    let { sheet, box } = fits ? { sheet: after.sheet, box: lower(after.box, 14) } : page(title, under);
    const line = (values: string[], y: number, font: PDFFont, colour: Colour) => {
      let x = box.xMm;
      columns.forEach(({ width, number }, i) => {
        const room = width * box.widthMm - 3;
        sheet.text(truncate(values[i]!, font, 10, room), { xMm: number ? x + room : x, yMm: y, font, sizePt: 10, colour, alignRight: number });
        x += width * box.widthMm;
      });
    };
    paginate(rows.map(() => ({ heightMm: 7 })), box.heightMm - 10).forEach((indexes, i) => {
      if (i > 0) ({ sheet, box } = page(`${title}, continued`, under));
      line(columns.map(({ head }) => head), box.yMm + 4, bold, MUTED);
      indexes.forEach((index, row) => {
        const y = box.yMm + 11 + row * 7;
        line(rows[index]!, y, regular, INK);
        sheet.line(box.xMm, y + 2.3, box.xMm + box.widthMm, y + 2.3, { widthPt: 0.5, colour: RULE });
      });
      box = lower(box, 14 + indexes.length * 7);
    });
    return { sheet, box };
  };

  const totals = `${count(venue.tables.length, "table")}, ${count(venue.tables.reduce((sum, one) => sum + placesAt(one), 0), "place")}`;

  roomPlan(venue, page(venue.couple ? `The tables for ${venue.couple}` : "The tables", [venue.venue, longDate(venue.date), totals].filter(Boolean).join(" · "), venue.room.width > venue.room.height ? LANDSCAPE : PORTRAIT), fonts);

  const sizes = table(
    "Table sizes and types",
    totals,
    [{ head: "Type", width: 0.17 }, { head: "Size", width: 0.2 }, { head: "Places at each", width: 0.17, number: true }, { head: "How many", width: 0.13, number: true }, { head: "Which", width: 0.33 }],
    alike(venue.tables).map((group) => [group.kind, group.size, String(group.places), String(group.tables.length), listed(group.tables)]),
  );
  const nameOf = new Map(venue.setups.map((setup) => [setup.id, setup.name || "Unnamed"]));
  table(
    "Every table",
    totals,
    [{ head: "Table", width: 0.26 }, { head: "Type", width: 0.17 }, { head: "Size", width: 0.2 }, { head: "Places", width: 0.1, number: true }, { head: "Laid as", width: 0.27 }],
    venue.tables.map((one) => [one.label, one.kind, one.size, String(placesAt(one)), one.setupId ? nameOf.get(one.setupId)! : "Not decided yet"]),
    sizes,
  );

  const used = setupsInUse(venue);
  for (const { setup, tables } of used) {
    const name = nameOf.get(setup.id)!;
    const [main, ...others] = alike(tables);
    howItIsLaid(setup, main!, page(name, `For ${listed(tables)}.`), fonts);

    // The same setup on its other sizes and types, six to a page.
    for (let from = 0; from < others.length; from += 6) {
      const { sheet, box } = page(`${name}, on the other tables`, "");
      const [widthMm, heightMm] = [box.widthMm / 2, box.heightMm / 3];
      others.slice(from, from + 6).forEach((group, i) => {
        const [xMm, yMm] = [box.xMm + (i % 2) * widthMm, box.yMm + Math.floor(i / 2) * heightMm];
        sheet.text(truncate(kindOf(group), bold, 10, widthMm - 4), { xMm, yMm: yMm + 4, font: bold, sizePt: 10, colour: INK });
        sheet.text(truncate(listed(group.tables), regular, 9, widthMm - 4), { xMm, yMm: yMm + 8.5, font: regular, sizePt: 9, colour: MUTED });
        const shape = group.tables[0]!.shape;
        drawTable(sheet, fit(tableBounds(shape), { xMm, yMm: yMm + 11, widthMm: widthMm - 4, heightMm: heightMm - 15 }), shape, setup);
      });
    }

    const totalOf = new Map(needs(setup, tables.map(placesAt)).map((need) => [`${need.name}\u0000${need.brings}`, need.total]));
    const lines = [
      ...setup.place.map((item) => ({ item, where: "At each place" })),
      ...setup.middle.map((item) => ({ item, where: "On the table" })),
    ].map(({ item, where }) => [
      item.name || KINDS[item.kind].name,
      where,
      `${tenth(item.width)} × ${tenth(item.height)} cm`,
      BROUGHT_BY[item.brings],
      String(totalOf.get(`${item.name || KINDS[item.kind].name}\u0000${item.brings}`)),
    ]);
    if (lines.length > 0) {
      table(
        `${name}: what goes on`,
        `For ${count(tables.length, "table")}. Things with the same name are counted together.`,
        [{ head: "What", width: 0.3 }, { head: "Where", width: 0.2 }, { head: "Size", width: 0.2 }, { head: "Who brings it", width: 0.18 }, { head: "Needed", width: 0.12, number: true }],
        // Two candles are one line: its total already holds both.
        [...new Map(lines.map((line) => [line.join("\u0000"), line])).values()],
      );
    }
  }

  if (used.length > 1) {
    table(
      "Everything needed",
      `To lay ${count(used.reduce((sum, { tables }) => sum + tables.length, 0), "table")}.`,
      [{ head: "What", width: 0.5 }, { head: "Who brings it", width: 0.3 }, { head: "Needed", width: 0.2, number: true }],
      allNeeds(venue)
        .sort((a, b) => BRINGS.indexOf(a.brings) - BRINGS.indexOf(b.brings))
        .map((need) => [need.name, BROUGHT_BY[need.brings], String(need.total)]),
    );
  }

  pages.forEach((sheet, i) => {
    const yMm = sheet.size.heightMm - MARGIN + 4;
    if (options.generatedOn) sheet.text(options.generatedOn, { xMm: MARGIN, yMm, font: regular, sizePt: 8, colour: MUTED });
    sheet.text(`Page ${i + 1} of ${pages.length}`, { xMm: sheet.size.widthMm - MARGIN, yMm, font: regular, sizePt: 8, colour: MUTED, alignRight: true });
  });
  return pdf.save();
}

/** The room from above: walls, zones, pillars, and every table with its chairs, name and number of places. */
function roomPlan({ room, tables }: VenueSheet, { sheet, box }: { sheet: Sheet; box: Box }, { regular, bold }: Fonts) {
  const frame = fit(room, box);
  for (const zone of room.zones) {
    const at = within(frame, zone.x, zone.y);
    const [widthMm, heightMm] = [zone.width * frame.mmPerCm, zone.height * frame.mmPerCm];
    sheet.rect(at.xMm, at.yMm, widthMm, heightMm, { colour: ACCENT, opacity: 0.12 });
    centred(sheet, truncate(zone.label, regular, 8, widthMm), at.xMm + widthMm / 2, at.yMm + heightMm / 2 + 1, regular, 8, MUTED);
  }
  for (const wall of room.walls) {
    const [from, to] = [within(frame, wall.x1, wall.y1), within(frame, wall.x2, wall.y2)];
    sheet.line(from.xMm, from.yMm, to.xMm, to.yMm, { widthPt: 1.2, colour: INK });
  }
  for (const pillar of room.pillars) {
    const at = within(frame, pillar.x, pillar.y);
    sheet.page.drawCircle({ x: mmToPt(at.xMm), y: mmToPt(sheet.size.heightMm - at.yMm), size: mmToPt(pillar.radius * frame.mmPerCm), color: paint(MUTED) });
  }
  for (const one of tables) drawTable(sheet, within(frame, one.x, one.y, one.turn), one.shape, null, 0.35);
  // Names last, so that no chair of the next table covers one.
  for (const one of tables) {
    const { shape, radius, inner = 0, cy = 0, width } = one.shape;
    // A curve's label sits on the table, not in the middle of the box round it.
    const at = within(within(frame, one.x, one.y, one.turn), 0, shape === "half-circle" || shape === "arc" ? cy - (radius + inner) / 2 : 0);
    centred(sheet, truncate(one.label, bold, 7, Math.max(width, 120) * frame.mmPerCm), at.xMm, at.yMm, bold, 7);
    centred(sheet, count(placesAt(one), "place"), at.xMm, at.yMm + 2.8, regular, 6, MUTED);
  }
}

/** One setup's page: the whole table above, and one place close up below, with everything named. */
function howItIsLaid(setup: TableSetup, main: Alike, { sheet, box }: { sheet: Sheet; box: Box }, fonts: Fonts) {
  const heading = (value: string, yMm: number) => sheet.text(truncate(value, fonts.bold, 10, box.widthMm), { xMm: box.xMm, yMm, font: fonts.bold, sizePt: 10, colour: INK });
  const clear = (whole: Box): Box => ({ ...whole, xMm: whole.xMm + NAMES_MM + 2, widthMm: whole.widthMm - (NAMES_MM + 2) * 2 });
  const half = box.heightMm / 2;

  heading(`The whole table: ${kindOf(main)}`, box.yMm + 4);
  const top: Box = { ...box, yMm: box.yMm + 7, heightMm: half - 10 };
  const shape = main.tables[0]!.shape;
  const table = fit(tableBounds(shape), clear(top));
  drawTable(sheet, table, shape, setup);
  callouts(sheet, table, setup.middle, 1, top, fonts);

  heading("Each place, the same at every chair", box.yMm + half + 4);
  const bottom: Box = { ...box, yMm: box.yMm + half + 7, heightMm: half - 9 };
  const deep = Math.max(50, ...setup.place.map((item) => item.y + Math.max(item.width, item.height) / 2 + 3));
  const place = fit({ x: -32, y: -deep, width: 64, height: deep + 12 }, clear(bottom));
  draw(sheet, place, [{ d: `M -32 ${-deep} H 32 V 0 H -32 Z` }], setup.cloth || CLOTH);
  // Only the front of the chair: enough to say which side the guest is.
  draw(sheet, place, [{ d: "M -21 11 V 9 Q -21 3 -15 3 H 15 Q 21 3 21 9 V 11" }], SEAT);
  for (const item of setup.place) drawItem(sheet, place, item, -item.y);
  callouts(sheet, place, setup.place, -1, bottom, fonts);
}
