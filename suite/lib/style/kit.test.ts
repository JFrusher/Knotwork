import { describe, expect, it, test } from "vitest";
import { BUNDLED_FONTS } from "@/apps/stationery/assets/fonts";
import { contrastRatio } from "@/apps/stationery/core/print/contrast";
import { COLOURS, LETTERING, ownPalette, READABLE, type Palette } from "./kit";

function expectReadable(palette: Palette) {
  for (const ink of [palette.text, palette.quiet, palette.accent]) {
    for (const behind of [palette.ground, palette.panel]) {
      expect(contrastRatio(ink, behind), `${ink} on ${behind}`).toBeGreaterThanOrEqual(READABLE);
    }
  }
}

test.each(Object.entries(COLOURS))("%s can be read", (_, palette) => expectReadable(palette));

test.each(Object.entries(LETTERING))("%s uses fonts Stationery has", (_, { heading, body }) => {
  const ids = BUNDLED_FONTS.map((font) => font.id);
  expect(ids).toContain(heading);
  expect(ids).toContain(body);
});

describe("a couple's own colours", () => {
  it("can be read, whatever they bring", () => {
    const steps = ["00", "33", "66", "99", "cc", "ff"];
    for (const r of steps) for (const g of steps) for (const b of steps) expectReadable(ownPalette(`#${r}${g}${b}`, "#ffffff"));
  });

  it("are kept exactly where they can be", () => {
    expect(ownPalette("#123a5c", "#f7d7da")).toMatchObject({ accent: "#123a5c", line: "#f7d7da" });
  });

  it("are darkened where words would be too pale", () => {
    expect(ownPalette("#f7d7da", "#f7d7da").accent).not.toBe("#f7d7da");
  });
});
