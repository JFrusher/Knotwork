/**
 * The scene graph, in millimetres, top-left origin, y increasing downward.
 *
 * Every stored coordinate in Stationery is a millimetre. No pixels, no points, no
 * inches live in state or in core/. Conversion happens only inside a renderer,
 * and the PDF y-flip happens in exactly one function (see render/pdf/renderPdf).
 */

import type { GuestBlock } from "@/lib/ceremony/guestCopy";
import type { Part } from "@/lib/style/kit";
import type { GuestRow } from "./data/rows";

export type Mm = number;
export type Pt = number;
/** `#rrggbb`. */
export type Hex = string;

export interface Point {
  x: Mm;
  y: Mm;
}

export interface Size {
  w: Mm;
  h: Mm;
}

export interface Rect extends Point, Size {}

/** A straight line, used for crop marks, cut lines and fold guides. */
export type Segment = readonly [Point, Point];

// ---------------------------------------------------------------------------
// Card and sheet
// ---------------------------------------------------------------------------

/** Paper a printer is fed. */
export type PaperName = "A4" | "LETTER" | "A3";
/**
 * `FIT` makes the page the card's own size plus its margins: one board or
 * poster per page, at full size, which is what a print shop wants.
 */
export type PageSizeName = PaperName | "FIT";
export type Orientation = "portrait" | "landscape";

/**
 * `horizontal` splits the card into a top and a bottom panel at
 * `foldPositionMm` from the top; `vertical` splits into left and right at
 * `foldPositionMm` from the left.
 */
export type FoldAxis = "none" | "horizontal" | "vertical";

export interface CardSpec {
  widthMm: Mm;
  heightMm: Mm;
  fold: FoldAxis;
  /** From the top (horizontal fold) or the left (vertical fold). */
  foldPositionMm: Mm;
  /** FR-STA-04. Rotate the back panel so it reads from across the table. */
  invertBackPanel: boolean;
  /** Fills bleed past the cut line; crop marks sit outside it. */
  bleedMm: Mm;
}

export type CardRotation = 0 | 90;

export interface SheetSpec {
  page: PageSizeName;
  orientation: Orientation;
  marginTopMm: Mm;
  marginRightMm: Mm;
  marginBottomMm: Mm;
  marginLeftMm: Mm;
  gapXMm: Mm;
  gapYMm: Mm;
  /** Rotate each card on the sheet to fit more of them. */
  cardRotationDeg: CardRotation;
  /** Non-printable border of a typical home printer. Advisory, not enforced. */
  printerMarginMm: Mm;
  cropMarks: boolean;
  cutLines: boolean;
  foldGuides: boolean;
  /** Screen only. Never drawn into the PDF. */
  bleedGuides: boolean;
  /**
   * Print the back of each card on the reverse of the sheet. The flip edge is a
   * property of the printer, not the design — see PrinterProfile.
   */
  duplex: boolean;
  /** The paper a `FIT` page is tiled onto, for printing a board at home. */
  tilePaper: PaperName;
  /**
   * PDF only. A strip along the foot of each sheet naming sizes, fold, applied
   * printer scale, card count and build hash, with a printed rule — so a
   * misconfigured print explains itself on paper (A8).
   */
  slugLine: boolean;
}

// ---------------------------------------------------------------------------
// Template elements (what the user drags)
// ---------------------------------------------------------------------------

export type ElementId = string;
export type HAlign = "left" | "center" | "right";
export type VAlign = "top" | "middle" | "bottom";
export type FitMode = "none" | "shrink" | "wrap" | "shrink-then-wrap";

/**
 * `"align"` means the text block sits wherever `align` puts it, so a centred
 * block keeps its centre as it shrinks and a right-aligned one keeps its right
 * edge. That covers most cases with one control.
 *
 * Any other value separates the two: `align` still decides how the lines sit
 * relative to EACH OTHER, while the anchor decides where the whole block sits
 * in the box. Centre-aligned lines anchored left shrink toward the left edge.
 */
export type ShrinkAnchor = "align" | HAlign;

export interface FitConfig {
  mode: FitMode;
  /** Floor for shrinking. Below this the text renders at the floor and reports overflow. */
  minFontSizePt: Pt;
  /** Ignored unless the mode wraps. */
  maxLines: number;
  /** The point the block shrinks around. */
  anchor: ShrinkAnchor;
}

/**
 * Which side of the sheet an element prints on. Absent means front — every
 * design written before duplex existed is a front-only design.
 */
export type CardSide = "front" | "back";

/**
 * Which page of a booklet an element is on: the cover, every inside page, or
 * the back. Absent means inside — the repeated page design. A card ignores it.
 */
export type PageRole = "cover" | "inside" | "back";

/**
 * Which part of the couple's style each colour, font and size is, by where it
 * is on the element: `{ colorHex: "accent", "heading.fontId": "heading" }`.
 * A design says it of itself; on a piece it is there only while the piece is in
 * Our style, and goes from anything the couple change by hand. See state/ourStyle.
 */
export type Roles = Record<string, Part>;

interface ElementBase {
  id: ElementId;
  roles?: Roles;
  /** Card-local, top-left origin. Which fold panel it belongs to is derived, never stored. */
  x: Mm;
  y: Mm;
  w: Mm;
  h: Mm;
  z: number;
  /** Front unless stated. See `sideOf`. */
  side?: CardSide;
  /** A booklet's page it is on. See `PageRole`. */
  page?: PageRole;
  /** Only on these pages of a booklet, by page number; absent or empty is every page of its role. */
  onPages?: number[];
}

/** Optical typography, per element. See core/text/optical. */
export interface OpticalSpec {
  opticalAlign: boolean;
  hangingPunctuation: boolean;
  /** `null` keeps the font's defaults. Otherwise the exact feature list to apply. */
  features: string[] | null;
}

/**
 * A text box that names whoever sits in one chair of a plan, stamped from a
 * room element. It says so with a chair token in its text; this says where
 * the box goes.
 */
export interface ChairLink {
  /** The room element it was stamped from, whose plan it follows. */
  from: ElementId;
  /** Seat `seat` of the card's own table (`table: null`), or of the table so named. */
  table: string | null;
  seat: number;
  /**
   * True: placed at its chair's name on every card, as the plan moves, and
   * nudged from there by `dx, dy` — restyling the plan. False: left wherever
   * it was put — names over your own artwork.
   */
  follow: boolean;
  dx: Mm;
  dy: Mm;
}

export interface TextElement extends ElementBase {
  kind: "text";
  /** Present when this box names a chair of a plan. See `ChairLink`. */
  chair?: ChairLink;
  /** e.g. `"{{First Name}} {{Last Name}}"`. Literal text needs no braces. */
  template: string;
  fontId: string;
  fontSizePt: Pt;
  align: HAlign;
  vAlign: VAlign;
  /** Multiple of font size. */
  lineHeight: number;
  colorHex: Hex;
  letterSpacingMm: Mm;
  fit: FitConfig;
  optical?: OpticalSpec;
}

export interface IconRule {
  /** Matched case-insensitively against the trimmed cell value. */
  match: string;
  iconId: string;
}

export interface IconElement extends ElementBase {
  kind: "icon";
  /** CSV column to read, e.g. `"Dietary"`. */
  sourceField: string;
  rules: IconRule[];
  /** `null` draws nothing when no rule matches. */
  fallbackIconId: string | null;
  colorHex: Hex;
}

export interface RectElement extends ElementBase {
  kind: "rect";
  fillHex: Hex | null;
  strokeHex: Hex | null;
  strokeWidthMm: Mm;
  dashed: boolean;
}

export interface LineElement extends ElementBase {
  kind: "line";
  strokeHex: Hex;
  strokeWidthMm: Mm;
  dashed: boolean;
}

/**
 * `contain` preserves the image's aspect inside the box; `stretch` fills it;
 * `cover` fills it with the aspect kept, cropping the overflow. See imageFit.
 */
export type ImageFit = "contain" | "stretch" | "cover";

export interface ImageElement extends ElementBase {
  kind: "image";
  /** Key into the image store. `null` until one is chosen. */
  imageId: string | null;
  fit: ImageFit;
  /** 0..1. Useful for a watermark sitting behind a name. */
  opacity: number;
  /**
   * The crop, under `cover` only, stored as ratios rather than a source
   * rectangle so it survives a box resize. Absent means 1 and centred, which is
   * what every design written before cropping existed meant. See imageFit.
   */
  zoom?: number;
  /** 0..1 of the artwork. The point held at the centre of the box. */
  focusX?: number;
  focusY?: number;
}

/**
 * One line per row of the artefact — the menu, the run-sheet, the seating list.
 *
 * The second half of the row-scope unlock (discovery §1). It resolves into an
 * ordinary resolved TEXT element whose lines happen to have come from many rows,
 * so neither renderer needed a single line of new code to draw one.
 *
 * Fit applies to the whole block rather than to a line: shrink until every line
 * fits the width AND the stack fits the height.
 */
export interface ListElement extends ElementBase {
  kind: "list";
  /** Per-row template, e.g. `"{{First Name}} — {{Meal}}"`. */
  itemTemplate: string;
  /** Printed before each line. Empty for none. */
  bullet: string;
  /** Rows whose line comes out empty are dropped rather than printed as a gap. */
  skipEmpty: boolean;
  fontId: string;
  fontSizePt: Pt;
  align: HAlign;
  vAlign: VAlign;
  lineHeight: number;
  colorHex: Hex;
  letterSpacingMm: Mm;
  fit: FitConfig;
  optical?: OpticalSpec;
}

/**
 * A block per group — per table — laid out in columns: the seating board.
 *
 * Each block is a heading from the group's first row and a line per row. One
 * size serves every block, shrunk together until the fullest one fits its
 * cell, so no table reads smaller than its neighbours. Like a list, it
 * resolves into ordinary text, so neither renderer draws it specially.
 */
export interface GridElement extends ElementBase {
  kind: "grid";
  /** The column whose values make the blocks, e.g. `"Table"`. Rows with none are left off. */
  groupBy: string;
  /** e.g. `"{{Table}}"`, from the block's first row. */
  headingTemplate: string;
  /** One line per row in the block, e.g. `"{{Name}}"`. */
  itemTemplate: string;
  /** Orders the lines within a block, by this column; empty keeps the room's order. */
  sortBy: string;
  /**
   * `cells`: a block per equal cell, one size shrunk until all fit — a seating
   * board. `columns`: blocks flow down newspaper columns at the size asked
   * for, and a list too long for one page carries on onto the next — a
   * finder, A to Z.
   */
  layout: "cells" | "columns";
  columns: number;
  /** Between blocks, both ways. */
  gapMm: Mm;
  fontId: string;
  /** The lines' size; the heading is `headingScale` times it. */
  fontSizePt: Pt;
  headingFontId: string;
  headingScale: number;
  headingColorHex: Hex;
  align: HAlign;
  lineHeight: number;
  colorHex: Hex;
  letterSpacingMm: Mm;
  /** `minFontSizePt` is the floor; a mode of `none` never shrinks. */
  fit: FitConfig;
}

/**
 * The room drawn to scale from the seating plan — every table, or the one this
 * card is for — with the guests' names at their seats. It resolves into
 * shapes, lines and text, so neither renderer draws a floor plan specially.
 */
export interface RoomElement extends ElementBase {
  kind: "room";
  /** The whole room, or the table this artefact is for (its `{{Table}}`). */
  show: "room" | "table";
  fontId: string;
  /** Names are set at this size or smaller: one size for every name at a chair. */
  fontSizePt: Pt;
  /** How far a name sits out from its chair, in chair radii. */
  nameGap: number;
  /**
   * Whether the plan names guests at numbered chairs itself. Off once those
   * names have been stamped out as boxes of their own (see `ChairLink`).
   */
  namesAtChairs: boolean;
  colorHex: Hex;
  tableHex: Hex;
  seatHex: Hex;
  wallHex: Hex;
  /** Each table's own name, on it. */
  tableLabels: boolean;
  walls: boolean;
}

/**
 * A QR code of whatever its template says — the guest link, by default, so a
 * phone held up to the board finds its table. Vector, so it is sharp at any
 * size; it resolves to a filled shape.
 */
export interface QrElement extends ElementBase {
  kind: "qr";
  /** e.g. `"{{Guest Link}}"`. */
  data: string;
  colorHex: Hex;
}

/**
 * A piece that is a folded booklet rather than cards: printed at home, two
 * pages to a side of `paper` and folded, or page by page for a print shop.
 */
export interface Booklet {
  output: "home" | "shop";
  paper: PaperName;
}

/** How one kind of line in the order of service is set. */
export interface ServiceStyle {
  fontId: string;
  fontSizePt: Pt;
  colorHex: Hex;
}

/**
 * The order of service, flowed: each part's title, its details — whose words,
 * a note for the guests, who leads it, the music — and the words the couple
 * chose to print. What does not fit carries on in the same box on the next
 * inside page. It resolves into ordinary text, so neither renderer draws it
 * specially.
 */
export interface ServiceElement extends ElementBase {
  kind: "service";
  heading: ServiceStyle;
  detail: ServiceStyle;
  words: ServiceStyle;
  /**
   * The face everyone's lines in responses are set in, at the words' size:
   * "All: We will." stands out from what the officiant says.
   */
  congregationFontId: string;
  /** Titles, details and poems. Prose and responses are always set from the left. */
  align: HAlign;
  /** Multiple of each line's size. */
  lineHeight: number;
  /** Between one part and the next. */
  gapMm: Mm;
}

/** The parts of the ceremony a service element sets, as Ceremony tells the guests them. */
export type ServiceBlock = GuestBlock;

export type CardElement =
  | TextElement
  | IconElement
  | RectElement
  | LineElement
  | ImageElement
  | ListElement
  | GridElement
  | RoomElement
  | QrElement
  | ServiceElement;

/**
 * Any field of any element kind, except the two that establish identity.
 *
 * `Partial<CardElement>` will not do: it is a union of partials, so it rejects a
 * patch that names a field only some members have. This maps over the union's
 * keys instead, giving each one the type it has on the members that declare it.
 */
type PatchableKey = Exclude<
  | keyof TextElement
  | keyof IconElement
  | keyof RectElement
  | keyof LineElement
  | keyof ImageElement
  | keyof ListElement
  | keyof GridElement
  | keyof RoomElement
  | keyof QrElement
  | keyof ServiceElement,
  "kind" | "id" | "roles"
>;

type FieldValue<K extends PropertyKey> =
  Extract<CardElement, Record<K, unknown>> extends infer E
    ? E extends Record<K, infer V>
      ? V
      : never
    : never;

export type ElementPatch = { [K in PatchableKey]?: FieldValue<K> };

/**
 * How many CSV rows one printed artefact consumes. Discovery §1.
 *
 * `per-row` is a place card, a badge, a gift tag. `per-group` is a table number
 * or a table menu. `document` is a kitchen run-sheet or a seating list. Absent
 * means per-row, which is what every design written before this existed meant.
 */
export type RowScope =
  | { kind: "per-row" }
  | { kind: "per-group"; byColumn: string }
  | { kind: "document" };

export interface Template {
  elements: CardElement[];
  backgroundHex: Hex | null;
  /** For the background, as an element's are for the element. */
  roles?: Roles;
  rowScope?: RowScope;
  /**
   * How a guest is named wherever a design names them by their chair — a plan's
   * labels, `{{At seat 3}}`, `{{Table 1, seat 3}}` — as tokens of the sitter's
   * own row: `"{{First Name}}"`, `"{{Last Name}}, {{First Name}}"`. Absent means
   * the whole name. See core/template/chairs.
   */
  chairName?: string;
  /**
   * Sparse per-row design patches, by row id then element id. See
   * core/template/overrides — design, not data, so it lives here and travels in
   * the project file.
   */
  overrides?: Record<string, Record<ElementId, ElementPatch>>;
}

/**
 * The seating plan as a room element needs it: positions in the plan's own
 * units, which the element scales into its box. Built outside core from the
 * wedding (state/roomScene) and handed in, as fonts and images are.
 */
export interface RoomScene {
  bounds: { x: number; y: number; w: number; h: number };
  walls: Segment[];
  /** A seat's drawn radius. */
  seatRadius: number;
  tables: RoomTable[];
}

export interface RoomTable {
  label: string;
  x: number;
  y: number;
  rotationDeg: number;
  /** The table's outline in its own coordinates, centred on 0,0, before rotation. */
  pathD: string;
  view: { x: number; y: number; w: number; h: number };
  /**
   * True when the table numbers its seats. Where it does not, guests sit where
   * they like: they are named inside the table, as Seating shows them, never
   * at a chair.
   */
  numbered: boolean;
  /** The largest box inside the table's outline, in its own coordinates. */
  interior: { x: number; y: number; w: number; h: number };
  seats: RoomSeat[];
}

export interface RoomSeat {
  x: number;
  y: number;
  /** Away from the table, unit length: where the name hangs. */
  out: Point;
  number: number;
  /** The sitter's row, as their own card reads it; null for an empty chair. */
  row: GuestRow | null;
}

// ---------------------------------------------------------------------------
// Resolved scene (after bindings + fitting). Renderers consume only this.
// ---------------------------------------------------------------------------

/**
 * A resolved element's box is in SHEET coordinates by the time it reaches a
 * renderer, and its content is rotated by `rotationDeg` about the box centre.
 * That single convention covers both fold inversion (180) and on-sheet card
 * rotation (90), so neither renderer needs to know why it is rotating.
 */
interface ResolvedBase {
  id: ElementId;
  /**
   * The design element this came from, when it is one of several pieces of
   * it — a grid's blocks. Selecting a piece selects the element.
   */
  sourceId?: ElementId;
  x: Mm;
  y: Mm;
  w: Mm;
  h: Mm;
  rotationDeg: number;
  z: number;
}

export interface ResolvedText extends ResolvedBase {
  kind: "text";
  lines: string[];
  fontId: string;
  /** The size fitting settled on. Both renderers use this verbatim. */
  fontSizePt: Pt;
  align: HAlign;
  vAlign: VAlign;
  /** Where the block sits in the box; `"align"` follows `align`. */
  anchor: ShrinkAnchor;
  lineHeight: number;
  colorHex: Hex;
  letterSpacingMm: Mm;
  /** True when the fit floor was hit and the text still does not fit. */
  overflowed: boolean;
  /** Carried through so both renderers lay the line out identically. */
  optical?: OpticalSpec;
}

export interface ResolvedIcon extends ResolvedBase {
  kind: "icon";
  /** SVG path data. `null` when no rule matched. */
  pathD: string | null;
  /** Knocked out of the shape — the diagonal bar on a "free from" mark. */
  cutD: string | null;
  /** The space `pathD` is drawn in, so it can be fitted to the element box. */
  view: { x: Mm; y: Mm; w: Mm; h: Mm };
  colorHex: Hex;
  /** What the knockout is painted in: the card's background, or paper white. */
  cutHex: Hex;
}

export interface ResolvedRect extends ResolvedBase {
  kind: "rect";
  fillHex: Hex | null;
  strokeHex: Hex | null;
  strokeWidthMm: Mm;
  dashed: boolean;
}

export interface ResolvedLine extends ResolvedBase {
  kind: "line";
  strokeHex: Hex;
  strokeWidthMm: Mm;
  dashed: boolean;
}

export interface ResolvedImage extends ResolvedBase {
  kind: "image";
  /** Everything a renderer needs to draw it. `null` when there is nothing to draw. */
  image: ResolvedImageSource | null;
  /**
   * The filename of an image the design references but this device does not
   * have; `null` when nothing is wrong. The screen draws a named placeholder
   * from it, and export is blocked — a silently blank card is the failure this
   * field exists to prevent (S-D1.4).
   */
  missingName: string | null;
  fit: ImageFit;
  opacity: number;
  /** The crop, absent when there is none. See `ImageElement`. */
  zoom?: number;
  focusX?: number;
  focusY?: number;
}

export interface ResolvedImageSource {
  id: string;
  /** Object URL for the screen. */
  url: string;
  /** Original bytes for the PDF. */
  data: Uint8Array;
  mime: "image/png" | "image/jpeg";
  /** Pixels, used to preserve aspect under `contain`. */
  naturalW: number;
  naturalH: number;
}

export type ResolvedElement =
  | ResolvedText
  | ResolvedIcon
  | ResolvedRect
  | ResolvedLine
  | ResolvedImage;

export interface CardScene {
  elements: ResolvedElement[];
  backgroundHex: Hex | null;
}

export interface PlacedCard {
  /** Top-left of the card's footprint on the sheet. */
  origin: Point;
  /** Footprint after any on-sheet rotation. */
  footprint: Size;
  /** Which artefact this slot holds — one guest, one table, or the whole list. */
  artefactIndex: number;
  /** How far past the footprint the background is painted. */
  bleedMm: Mm;
  scene: CardScene;
}

export interface SheetGuides {
  cropMarks: Segment[];
  cutLines: Segment[];
  foldGuides: Segment[];
  /** Screen only. */
  bleedBoxes: Rect[];
}

export interface Sheet {
  index: number;
  pageWidthMm: Mm;
  pageHeightMm: Mm;
  cards: PlacedCard[];
  guides: SheetGuides;
  /** One card to a page made for it: the PDF says where to trim. */
  ownPage?: boolean;
}
