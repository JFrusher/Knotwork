import { describe, expect, it } from "vitest";
import { applyPreset, STOCK_PRESETS } from "../data/stockPresets";
import type { CardSpec, SheetSpec } from "../types";
import { cardOriginOnSheet, computeLayout, fitCount, sheetPageMm, usableSize } from "./pageLayout";

const card = (over: Partial<CardSpec> = {}): CardSpec => ({
  widthMm: 85,
  heightMm: 55,
  fold: "none",
  foldPositionMm: 0,
  invertBackPanel: false,
  bleedMm: 0,
  ...over,
});

const sheet = (over: Partial<SheetSpec> = {}): SheetSpec => ({
  page: "A4",
  tilePaper: "A4",
  orientation: "portrait",
  marginTopMm: 10,
  marginRightMm: 10,
  marginBottomMm: 10,
  marginLeftMm: 10,
  gapXMm: 5,
  gapYMm: 5,
  cardRotationDeg: 0,
  printerMarginMm: 5,
  cropMarks: true,
  cutLines: true,
  foldGuides: true,
  bleedGuides: true,
  duplex: false,
  slugLine: false,
  ...over,
});

describe("fitCount", () => {
  it("counts gaps only between cards", () => {
    // 190 available, 85 wide, 5 gap -> 85 + 5 + 85 = 175 fits, a third would need 265.
    expect(fitCount(190, 85, 5)).toBe(2);
  });

  it("fits exactly when the maths is exact", () => {
    expect(fitCount(175, 85, 5)).toBe(2);
    expect(fitCount(174.99, 85, 5)).toBe(1);
  });

  it("returns 0 when a single card does not fit", () => {
    expect(fitCount(80, 85, 5)).toBe(0);
    expect(fitCount(190, 0, 5)).toBe(0);
  });
});

describe("a page the card's own size", () => {
  it("is the card and its margins, so exactly one fits, at full size", () => {
    const board = card({ widthMm: 594, heightMm: 841 });
    const fit = sheet({ page: "FIT", marginTopMm: 8, marginRightMm: 8, marginBottomMm: 8, marginLeftMm: 8 });
    expect(sheetPageMm(board, fit)).toEqual({ w: 610, h: 857 });
    expect(computeLayout(board, fit)).toMatchObject({ perSheet: 1, origin: { x: 8, y: 8 } });
  });

  it("holds its card however the margins add up in floating point", () => {
    const fiveInch = card({ widthMm: 127, heightMm: 127 });
    const half = sheet({ page: "FIT", marginTopMm: 12.7, marginRightMm: 12.7, marginBottomMm: 12.7, marginLeftMm: 12.7 });
    expect(computeLayout(fiveInch, half).perSheet).toBe(1);
  });

  it("is the named paper otherwise", () => {
    expect(sheetPageMm(card(), sheet({ page: "A3" }))).toEqual({ w: 297, h: 420 });
  });
});

describe("computeLayout", () => {
  it("hits the spec's worked example: A4, 85x55, 10mm margins, 5mm gaps", () => {
    const layout = computeLayout(card(), sheet());
    expect(usableSize(card(), sheet())).toEqual({ w: 190, h: 277 });
    expect(layout.cols).toBe(2);
    expect(layout.rows).toBe(4);
    expect(layout.perSheet).toBe(8);
  });

  it("places card index 5 at (107.5, 151)", () => {
    const layout = computeLayout(card(), sheet());
    // Two columns use 175 of 190 and four rows 235 of 277, so the block starts at (17.5, 31).
    // col 1, row 2: x = 17.5 + 1*(85+5), y = 31 + 2*(55+5)
    expect(cardOriginOnSheet(5, layout)).toEqual({ x: 107.5, y: 151 });
  });

  it("centres a lone card between the margins", () => {
    const a5 = card({ widthMm: 148, heightMm: 210 });
    expect(computeLayout(a5, sheet())).toMatchObject({ perSheet: 1, origin: { x: 31, y: 43.5 } });
    expect(computeLayout(a5, sheet({ marginLeftMm: 30 })).origin.x).toBe(41);
  });

  it("leaves every pre-cut sheet on its own grid", () => {
    for (const preset of STOCK_PRESETS) {
      const stock = applyPreset(preset);
      const { origin } = computeLayout(card(stock.card), sheet(stock.sheet));
      expect([preset.id, Math.abs(origin.x - stock.sheet.marginLeftMm) < 0.02, Math.abs(origin.y - stock.sheet.marginTopMm) < 0.02]).toEqual([preset.id, true, true]);
    }
  });

  it("keeps every card inside the usable area", () => {
    const s = sheet();
    const layout = computeLayout(card(), s);
    for (let i = 0; i < layout.perSheet; i++) {
      const o = cardOriginOnSheet(i, layout);
      expect(o.x).toBeGreaterThanOrEqual(s.marginLeftMm);
      expect(o.y).toBeGreaterThanOrEqual(s.marginTopMm);
      expect(o.x + layout.footprint.w).toBeLessThanOrEqual(layout.pageWidthMm - s.marginRightMm);
      expect(o.y + layout.footprint.h).toBeLessThanOrEqual(layout.pageHeightMm - s.marginBottomMm);
    }
  });

  it("uses the rotated footprint when cards are turned on the sheet", () => {
    const layout = computeLayout(card({ widthMm: 85, heightMm: 110 }), sheet({ cardRotationDeg: 90 }));
    expect(layout.footprint).toEqual({ w: 110, h: 85 });
    // 190 usable across / 110 -> 1 col; 277 usable down / 85 with 5 gap -> 3 rows.
    expect(layout.cols).toBe(1);
    expect(layout.rows).toBe(3);
  });

  it("swaps the page for landscape", () => {
    const layout = computeLayout(card(), sheet({ orientation: "landscape" }));
    expect(layout.pageWidthMm).toBe(297);
    expect(layout.pageHeightMm).toBe(210);
  });

  it("reports zero rather than throwing when the card is larger than the page", () => {
    const layout = computeLayout(card({ widthMm: 400, heightMm: 400 }), sheet());
    expect(layout.perSheet).toBe(0);
    expect(() => cardOriginOnSheet(0, layout)).toThrow(/no cards fit/i);
  });
});
