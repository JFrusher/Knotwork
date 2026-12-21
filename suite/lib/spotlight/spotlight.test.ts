import { describe, expect, it } from "vitest";
import { NO_TIPS_YET, type TipState } from "@/lib/tips/tips";
import { chooseSpotlight } from "./spotlight";

const both = new Set(["place-cards", "timeline"]);

describe("spotlights", () => {
  it("shows only features the wedding has", () => {
    expect(chooseSpotlight(new Set(["timeline"]), NO_TIPS_YET, "2026-12-21").spotlight?.id).toBe("day-follows");
    expect(chooseSpotlight(new Set(), NO_TIPS_YET, "2026-12-21").spotlight).toBeNull();
  });

  it("shows one a day, then the next, then goes round again", () => {
    let state: TipState = NO_TIPS_YET;
    const ids = ["2026-12-21", "2026-12-21", "2026-12-22", "2026-12-23"].map((day) => {
      const chosen = chooseSpotlight(both, state, day);
      state = chosen.state;
      return chosen.spotlight?.id;
    });
    expect(ids).toEqual(["seat-to-card", "seat-to-card", "day-follows", "seat-to-card"]);
  });

  it("never shows one that was muted", () => {
    expect(chooseSpotlight(both, { ...NO_TIPS_YET, muted: ["seat-to-card", "day-follows"] }, "2026-12-21").spotlight).toBeNull();
  });
});
