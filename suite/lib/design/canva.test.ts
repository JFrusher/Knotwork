import { describe, expect, it } from "vitest";
import { artworkPixels, fitsCard, sharpEnough, withBleed } from "./canva";

describe("the size to draw your own artwork at", () => {
  it("is 300 dpi for a card", () => {
    expect(artworkPixels({ widthMm: 85, heightMm: 55 })).toEqual({ w: 1004, h: 650 });
    expect(artworkPixels({ widthMm: 127, heightMm: 178 })).toEqual({ w: 1500, h: 2102 });
  });

  it("stays inside Canva's limit for a board, in the same shape", () => {
    const size = artworkPixels({ widthMm: 594, heightMm: 841 });
    expect(size.w * size.h).toBeLessThanOrEqual(25_000_000);
    expect(size.h).toBeGreaterThan(5900);
    expect(fitsCard(size, { widthMm: 594, heightMm: 841 })).toBe(true);
  });

  it("is still inside the limit once rounded to whole pixels", () => {
    const size = artworkPixels({ widthMm: 320, heightMm: 560 });
    expect(size.w * size.h).toBeLessThanOrEqual(25_000_000);
  });

  it("refuses a picture of another shape", () => {
    expect(fitsCard({ w: 1080, h: 1080 }, { widthMm: 85, heightMm: 55 })).toBe(false);
  });
});

describe("what is drawn on", () => {
  it("includes the bleed, so nothing is left white after trimming", () => {
    expect(withBleed({ widthMm: 85, heightMm: 55, bleedMm: 3 })).toEqual({ widthMm: 91, heightMm: 61 });
  });

  it("refuses a picture too small to print sharply", () => {
    expect(sharpEnough({ w: 85, h: 55 }, { widthMm: 85, heightMm: 55 })).toBe(false);
    expect(sharpEnough({ w: 502, h: 319 }, { widthMm: 85, heightMm: 55 })).toBe(false);
    expect(sharpEnough({ w: 502, h: 325 }, { widthMm: 85, heightMm: 55 })).toBe(true);
  });
});
