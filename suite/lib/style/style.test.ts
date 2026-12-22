import { describe, expect, it } from "vitest";
import { COLOURS } from "./kit";
import { paletteOf, readStyle, withStyle, type Style } from "./style";

const sage: Style = { colours: "sage", lettering: "clean", layout: "modern" };

describe("our style", () => {
  it("is nothing until the couple save one", () => {
    expect(readStyle({})).toBeNull();
    expect(readStyle(undefined)).toBeNull();
  });

  it("comes back as it was saved, from the kit or with their own colours", () => {
    const own: Style = { ...sage, colours: { main: "#123a5c", second: "#f7d7da" } };
    expect(readStyle(withStyle({}, sage))).toEqual(sage);
    expect(readStyle(withStyle({}, own))).toEqual(own);
    expect(paletteOf(sage)).toBe(COLOURS.sage);
    expect(paletteOf(own).line).toBe("#f7d7da");
  });

  it("keeps what a newer Knotwork put beside it", () => {
    expect(withStyle({ motif: "leaves" }, sage)).toEqual({ motif: "leaves", ...sage });
  });

  it("changes one part without touching one only a newer Knotwork knows", () => {
    expect(withStyle({ ...sage, colours: "lilac" }, { layout: "script" })).toEqual({ ...sage, colours: "lilac", layout: "script" });
  });

  it("still opens with a part it does not know, or a colour that is not one", () => {
    expect(readStyle({ ...sage, lettering: "chalk" })).toEqual({ ...sage, lettering: "flowing" });
    expect(readStyle({ ...sage, colours: { main: "red", second: "#ffffff" } })).toEqual({ ...sage, colours: "gold" });
  });
});
