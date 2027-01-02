import { describe, expect, it } from "vitest";
import { artworkPixels, fitsCard } from "./canva";

describe("the size to draw your own artwork at", () => {
  it("is 300 dpi for a card", () => {
    expect(artworkPixels({ widthMm: 85, heightMm: 55 })).toEqual({ w: 1004, h: 650 });
    expect(artworkPixels({ widthMm: 127, heightMm: 178 })).toEqual({ w: 1500, h: 2102 });
  });

  it("stays inside Canva's limit for a board, in the same shape", () => {
    const size = artworkPixels({ widthMm: 594, heightMm: 841 });
    expect(size.h).toBe(3125);
    expect(fitsCard(size, { widthMm: 594, heightMm: 841 })).toBe(true);
  });

  it("refuses a picture of another shape", () => {
    expect(fitsCard({ w: 1080, h: 1080 }, { widthMm: 85, heightMm: 55 })).toBe(false);
  });
});
