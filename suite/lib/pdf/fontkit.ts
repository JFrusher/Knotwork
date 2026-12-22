import fontkit from "@pdf-lib/fontkit";

/** The parts of fontkit's TrueType subset that its own types leave out. */
interface TrueTypeSubset {
  loca: { version?: 0 | 1 };
  _addGlyph(id: number): number;
}

/**
 * fontkit, writing exact glyph positions in every TrueType subset.
 *
 * Left alone, it stores half of each position in a small subset. In a font
 * whose glyphs have odd lengths that rounds down, and letters go missing from
 * the print.
 */
const exactFontkit: typeof fontkit = {
  ...fontkit,
  create(data, postscriptName) {
    const font = fontkit.create(data, postscriptName);
    const createSubset = font.createSubset.bind(font);
    font.createSubset = () => {
      const subset = createSubset();
      if ("_addGlyph" in subset) writeExactPositions(subset as unknown as TrueTypeSubset);
      return subset;
    };
    return font;
  },
};

/** fontkit makes a new position table for each write, so it is marked as glyphs go in. */
function writeExactPositions(subset: TrueTypeSubset): void {
  const addGlyph = subset._addGlyph.bind(subset);
  subset._addGlyph = (id) => {
    subset.loca.version = 1;
    return addGlyph(id);
  };
}

export default exactFontkit;
