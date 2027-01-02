import { pageSizeMm } from "../units";
import type { CardRotation, CardSpec, Mm, Point, SheetSpec, Size } from "../types";
import { cardFootprint } from "./transform";

export interface PageLayout {
  pageWidthMm: Mm;
  pageHeightMm: Mm;
  /** Card footprint on the sheet, after any on-sheet rotation. */
  footprint: Size;
  cardRotationDeg: CardRotation;
  cols: number;
  rows: number;
  perSheet: number;
  /** Top-left of the card at index 0. */
  origin: Point;
  gapXMm: Mm;
  gapYMm: Mm;
}

const PRINT_BLEED_MM = 3;

/** The card as it is printed: a page of its own goes to a print shop, which cuts into the bleed. */
export function printCard(card: CardSpec, sheet: SheetSpec): CardSpec {
  return sheet.page === "FIT" ? { ...card, bleedMm: Math.max(card.bleedMm, PRINT_BLEED_MM) } : card;
}

/**
 * The page itself. A `FIT` page is the card plus its margins, so exactly one
 * fits; any other is the paper it names.
 */
export function sheetPageMm(card: CardSpec, sheet: SheetSpec): Size {
  if (sheet.page !== "FIT") return pageSizeMm(sheet.page, sheet.orientation);
  const footprint = cardFootprint({ w: card.widthMm, h: card.heightMm }, sheet.cardRotationDeg);
  return {
    w: footprint.w + sheet.marginLeftMm + sheet.marginRightMm,
    h: footprint.h + sheet.marginTopMm + sheet.marginBottomMm,
  };
}

/** The rectangle inside the margins that cards may occupy. */
export function usableSize(card: CardSpec, sheet: SheetSpec): Size {
  // Exactly the card on a page made to fit it: adding the margins and taking
  // them away again is not exact in floating point, and a hair short fits none.
  if (sheet.page === "FIT") return cardFootprint({ w: card.widthMm, h: card.heightMm }, sheet.cardRotationDeg);
  const page = sheetPageMm(card, sheet);
  return {
    w: page.w - sheet.marginLeftMm - sheet.marginRightMm,
    h: page.h - sheet.marginTopMm - sheet.marginBottomMm,
  };
}

/**
 * How many cards of `size` fit across `available` with `gap` between them.
 *
 * n cards need n*size + (n-1)*gap, so n = floor((available + gap) / (size + gap)).
 * Gaps only sit between cards, never against the margin.
 */
export function fitCount(available: Mm, size: Mm, gap: Mm): number {
  if (size <= 0 || available < size) return 0;
  return Math.max(0, Math.floor((available + gap) / (size + gap)));
}

export function computeLayout(card: CardSpec, sheet: SheetSpec): PageLayout {
  const page = sheetPageMm(card, sheet);
  const footprint = cardFootprint({ w: card.widthMm, h: card.heightMm }, sheet.cardRotationDeg);
  const usable = usableSize(card, sheet);

  const cols = fitCount(usable.w, footprint.w, sheet.gapXMm);
  const rows = fitCount(usable.h, footprint.h, sheet.gapYMm);

  // Spare paper is split evenly. With no cuts to make the stock is pre-cut, and the margins say exactly where its labels are.
  const centred = sheet.cutLines || sheet.cropMarks;
  const spareW = centred ? usable.w - (cols * footprint.w + (cols - 1) * sheet.gapXMm) : 0;
  const spareH = centred ? usable.h - (rows * footprint.h + (rows - 1) * sheet.gapYMm) : 0;

  return {
    pageWidthMm: page.w,
    pageHeightMm: page.h,
    footprint,
    cardRotationDeg: sheet.cardRotationDeg,
    cols,
    rows,
    perSheet: cols * rows,
    origin: { x: sheet.marginLeftMm + spareW / 2, y: sheet.marginTopMm + spareH / 2 },
    gapXMm: sheet.gapXMm,
    gapYMm: sheet.gapYMm,
  };
}

/** Top-left of the nth card on a sheet. Fills left to right, then top to bottom. */
export function cardOriginOnSheet(indexOnPage: number, layout: PageLayout): Point {
  if (layout.cols <= 0) throw new Error("No cards fit this sheet; nothing to place.");
  const col = indexOnPage % layout.cols;
  const row = Math.floor(indexOnPage / layout.cols);
  return {
    x: layout.origin.x + col * (layout.footprint.w + layout.gapXMm),
    y: layout.origin.y + row * (layout.footprint.h + layout.gapYMm),
  };
}
