import { describe, expect, it } from "vitest";
import { NO_TIPS_YET, type TipState } from "@/lib/tips/tips";
import { chooseSpotlight } from "./spotlight";

const both = new Set(["place-cards", "timeline"]);
const all = ["seat-to-card", "day-follows", "find-anything"];

describe("spotlights", () => {
  it("shows only features the wedding has", () => {
    expect(chooseSpotlight(new Set(["timeline"]), NO_TIPS_YET, "2026-12-21").spotlight?.id).toBe("day-follows");
    // The ones that belong to no tool are always on offer.
    expect(chooseSpotlight(new Set(), NO_TIPS_YET, "2026-12-21").spotlight?.id).toBe("find-anything");
  });

  it("shows one a day, then the next, then goes round again", () => {
    let state: TipState = NO_TIPS_YET;
    const ids = ["2026-12-21", "2026-12-21", "2026-12-22", "2026-12-23"].map((day) => {
      const chosen = chooseSpotlight(both, state, day);
      state = chosen.state;
      return chosen.spotlight?.id;
    });
    expect(ids).toEqual(["seat-to-card", "seat-to-card", "day-follows", "find-anything"]);
  });

  it("never shows one that was muted", () => {
    expect(chooseSpotlight(both, { ...NO_TIPS_YET, muted: all }, "2026-12-21").spotlight).toBeNull();
  });
});
