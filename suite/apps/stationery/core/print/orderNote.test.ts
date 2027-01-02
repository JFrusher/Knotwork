import { describe, expect, it } from "vitest";
import { defaultCard, defaultSheet } from "../template/defaults";
import { orderNote } from "./orderNote";

describe("the order note", () => {
  const card = { ...defaultCard(), widthMm: 85, heightMm: 55, bleedMm: 0 };
  const sheet = { ...defaultSheet(), page: "FIT" as const };

  it("gives the finished size, how many and the bleed the PDF is made with", () => {
    expect(orderNote(card, sheet, 96, false)).toContain("Finished size: 85 × 55mm\nQuantity: 96, each one different\nPrinted one side, one to a page\nBleed: 3mm");
  });

  it("says when the backs are in the file too", () => {
    expect(orderNote(card, sheet, 96, true)).toContain("front and back on alternate pages");
  });
});
