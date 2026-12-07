import { describe, expect, it } from "vitest";
import { fitBox, fitDock } from "./usePanelFrame";

const screen = { width: 1280, height: 800 };

describe("Charis's frame", () => {
  it("keeps a moved box on the screen and big enough to use", () => {
    expect(fitBox({ x: 1200, y: -50, w: 600, h: 500 }, screen)).toEqual({ x: 672, y: 8, w: 600, h: 500 });
    expect(fitBox({ x: 100, y: 100, w: 100, h: 100 }, screen)).toEqual({ x: 100, y: 100, w: 360, h: 320 });
    // A smaller window shrinks a big box rather than losing it.
    expect(fitBox({ x: 0, y: 0, w: 1200, h: 780 }, { width: 800, height: 600 })).toEqual({ x: 8, y: 8, w: 784, h: 584 });
  });

  it("keeps the docked column between 320px and half the screen", () => {
    expect(fitDock(100, screen)).toBe(320);
    expect(fitDock(900, screen)).toBe(640);
    expect(fitDock(500, screen)).toBe(500);
  });
});
